import { describe, expect, it } from 'vitest';
import { COMBO_COUNT, newDeck, parseCards, rankOf, RANKS, suitOf, SUITS } from '@/poker/cards';
import { allHands } from '@/poker/ranges';
import { legal } from '@/poker/rules';
import { playHand } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import { decisionFacts, winnable } from './facts';

/** Blinds of 1 and half a big blind of 100 cents; the hero has the button. */
const BLINDS = { sb: 50, bb: 100, button: 0 };

/** Facts of the hero's decision when nothing is known about anybody's cards. */
function factsOf(state: HandState) {
  const { board, config } = state;
  const seats = config.seats.length;
  const options = legal(state)!;
  const even = new Float32Array(COMBO_COUNT).fill(0.5);
  const response = { fold: 0.4, raise: 0.1, equityWhenCalled: 0.45, equityWhenFolded: 0.7 };
  const raise = options.raise && ({ kind: options.toCall > 0 ? 'raise' : 'bet', to: options.raise.min } as const);
  return decisionFacts(
    state,
    {
      tier: 'solver',
      options: [options.fold, options.call ?? options.check, raise].flatMap((action) =>
        action ? [{ action, ev: 0, freq: 0.5, noise: 0, rangeFreq: 0.5, response: action === raise ? response : null, strategy: even }] : [],
      ),
      equity: 0.5,
      rangeEquity: 0.5,
      ranges: Array.from({ length: seats }, () => allHands(board)),
      equitiesOf: () => even,
      versus: [],
    },
    { index: 0, event: state.events.length, chosen: -1 },
    () => false,
  );
}

describe('the pot a player can win', () => {
  it('is everything in the middle as long as the player can match every bet', () => {
    // Heads-up, the hero has the button: call, check; the big blind bets 4 bb into 2 bb.
    const state = playHand([10_000, 10_000], 'c x | 400', BLINDS);
    expect(state.toAct).toBe(0);
    expect(winnable(state, 0)).toBe(state.pot);
    expect(factsOf(state)).toMatchObject({ pot: 600, toCall: 400, betFaced: 2 });
  });

  it('leaves out the part of a bet that is more than the player has', () => {
    // The hero has 5 bb left when the big blind moves all-in for 99 bb into 2 bb.
    const state = playHand([600, 10_000], 'c x | a', BLINDS);
    expect(state.toAct).toBe(0);
    const facts = factsOf(state);
    expect(facts).toMatchObject({ pot: 200 + 500, toCall: 500, betFaced: 2.5 });
    // 5 bb to win 7 bb: the call needs 5/12, whatever the size of the other stack.
    expect(facts.toCall / (facts.pot + facts.toCall)).toBeCloseTo(5 / 12, 12);
  });

  it('counts every opponent up to the stack of the player, folded ones included', () => {
    // Button 100 bb raises to 10 bb, small blind re-raises to 40 bb, the hero in the big blind has 20 bb.
    const state = playHand([2_000, 10_000, 10_000], '1000 4000', { ...BLINDS, button: 1 });
    expect(state.toAct).toBe(0);
    expect(state.pot).toBe(1000 + 4000 + 100);
    expect(factsOf(state)).toMatchObject({ pot: 1000 + 2000 + 100, toCall: 1900 });
  });
});

describe('what a bet leads to', () => {
  const answers = (smallBlind: number, line: string): readonly unknown[] =>
    factsOf(playHand([10_000, smallBlind, 10_000], line, BLINDS)).options.flatMap(({ response }) => response ?? []);

  it('is that everybody may fold, as long as everybody still can', () => {
    expect(answers(10_000, '300 1000 c c | x x')).toMatchObject([{ fold: 0.4 }]);
    expect(answers(1000, '300 f c | x')).toMatchObject([{ fold: 0.4 }]);
  });

  it('is nothing to put in one figure once somebody is all-in and stays whatever happens', () => {
    expect(answers(1000, '300 a c c | x')).toEqual([]);
  });
});

describe('the cards that change a board', () => {
  /** The share of next cards that do, for a hero who holds these two. */
  function volatility(board: string, hole: string): number {
    const line = parseCards(board).length === 4 ? 'c x | x x | x' : 'c x | x';
    return factsOf(playHand([10_000, 10_000], line, { ...BLINDS, holes: [hole], board })).next!.volatility;
  }

  it.each([
    // Dry boards: only a second top card or a higher one is news.
    ['Kh 7d 2c', '9s 9c', '', 'AK'],
    ['As 8d 3c', 'Kh Qh', '', 'A'],
    ['Ad 8c 8h', 'Kh Qh', '', 'A'],
    ['Qh 8d 3c', '9s 9c', '', 'AKQ'],
    ['Kh 8d 3c 5s', 'As Kd', '', 'AK'],
    // Small cards leave room for more overcards.
    ['Tc 6d 2s', '9s 9c', '', 'AKQJT'],
    ['9d 5s 2h', 'As Kd', '', 'AKQJT9'],
    // Two cards of a suit: a third one makes a flush possible.
    ['Ks 7s 2d', 'Ah Qc', 's', 'AK'],
    ['Jd 4d 2s', 'Ah Jh', 'd', 'AKQJ'],
    // An eight brings straights for T-9 and 6-5.
    ['Jd 4d 2s 7c', 'Ah Jh', 'd', 'AKQJ8'],
    // Four to a straight, and every pair where straights are possible.
    ['Kh Qh Jd', '8s 8c', 'h', 'AKQJT9'],
    ['Jh Tc 8h', 'As Kd', 'h', 'AKQJT987'],
    ['6d 5c 4h', 'As Ac', '', 'AKQJT8765432'],
    // Three-two would have a straight already, but nobody plays it: small pairs stay blanks.
    ['As 4d 5c', 'Kh Qc', '', 'A32'],
    // The flush is there already, so a pair fills somebody up.
    ['Ah 7h 2h', 'Ks Kc', 'h', 'A72'],
  ])('are on %s, for %s, all of "%s" and the ranks %s', (board, hole, suit, ranks) => {
    const unseen = newDeck().filter((card) => !parseCards(board + hole).includes(card));
    const changing = unseen.filter((card) => suit === SUITS.charAt(suitOf(card)) || ranks.includes(RANKS.charAt(rankOf(card))));
    expect(volatility(board, hole)).toBeCloseTo(changing.length / unseen.length, 10);
  });

  it('are few on a dry board and most of the deck on a wet one', () => {
    for (const dry of ['Kh 7d 2c', 'As 8d 3c', 'Qh 8d 3c', 'Ad 8c 8h']) expect(volatility(dry, 'Js 9c')).toBeLessThan(0.25);
    for (const wet of ['Jh Tc 8h', 'Th 9h 7c', '8s 7s 6d']) expect(volatility(wet, 'As Kd')).toBeGreaterThan(0.6);
  });
});
