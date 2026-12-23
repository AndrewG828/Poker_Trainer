import { describe, expect, it } from 'vitest';
import { cardName } from './cards';
import { playHand, trace } from './testing';
import type { HandState, TableView } from './types';
import { viewAt } from './view';

const DEEP = 10_000;

/** The view right after the event with this description. */
function after(hand: HandState, event: string): TableView {
  const index = trace(hand).findIndex((line) => line.startsWith(event));
  if (index < 0) throw new Error(`No "${event}" in ${trace(hand).join(', ')}`);
  return viewAt(hand.config, hand.events, index + 1);
}

const names = (cards: readonly number[]): string => cards.map(cardName).join(' ');

describe('viewAt', () => {
  // Aces are all-in for the main pot, kings beat queens for the side pot.
  const hand = playHand([DEEP, 2000, 5000], '600 a c c | 3000 c', {
    holes: ['Qh Qd', 'Ah Ad', 'Kh Kd'],
    board: '2c 7s 9d Jh 3c',
  });

  it('starts with full stacks and an empty table', () => {
    const view = viewAt(hand.config, hand.events, 0);
    expect(view).toMatchObject({ cursor: 0, street: 0, board: [], pot: 0, collected: 0, toAct: -1, winners: [], over: false });
    expect(view.pots).toEqual([{ amount: 0, eligible: [0, 1, 2] }]);
    expect(view.seats.map((s) => [s.stack, s.bet, s.last])).toEqual([
      [DEEP, 0, null],
      [2000, 0, null],
      [5000, 0, null],
    ]);
    expect(view.seats.map((s) => `${s.id} ${s.name} ${s.position}`)).toEqual([
      'hero You BTN',
      'bot-1 Bot 1 SB',
      'bot-2 Bot 2 BB',
    ]);
  });

  it('accepts any cursor', () => {
    expect(viewAt(hand.config, hand.events, -3)).toEqual(viewAt(hand.config, hand.events, 0));
    expect(viewAt(hand.config, hand.events, 999)).toEqual(viewAt(hand.config, hand.events, hand.events.length));
  });

  it('gives the turn only once the blinds are in', () => {
    expect(after(hand, '1 sb')).toMatchObject({ toAct: -1, pot: 100 });
    expect(after(hand, '2 bb')).toMatchObject({ toAct: 0, pot: 300, collected: 0 });
    expect(after(hand, '0 raise 600')).toMatchObject({ toAct: 1, pot: 900 });
  });

  it('shows the hero their own cards and the others theirs after the reveal', () => {
    const visible = (view: TableView): string[] => view.seats.map((s) => (s.hole ? names(s.hole) : '-'));
    expect(visible(viewAt(hand.config, hand.events, 0))).toEqual(['Qh Qd', '-', '-']);
    expect(visible(after(hand, 'flop'))).toEqual(['Qh Qd', '-', '-']);
    expect(visible(after(hand, 'reveal 2'))).toEqual(['Qh Qd', '-', 'Kh Kd']);
    expect(visible(viewAt(hand.config, hand.events, 999))).toEqual(['Qh Qd', 'Ah Ad', 'Kh Kd']);
  });

  it('names a hand when it is face up and the flop is out', () => {
    expect(after(hand, '0 raise').seats[0].value).toBeNull();
    expect(after(hand, 'flop').seats[0].value?.long).toBe('Pair of queens');
    expect(after(hand, 'flop').seats[1].value).toBeNull();
    expect(after(hand, 'river').seats[1].value?.long).toBe('Pair of aces');
  });

  it('remembers the last action of each seat until the next street', () => {
    const last = (view: TableView): unknown => view.seats.map((s) => s.last && `${s.last.kind} ${s.last.to}`);
    expect(last(after(hand, '2 bb'))).toEqual([null, 'sb 100', 'bb 200']);
    expect(last(after(hand, '1 raise'))).toEqual(['raise 600', 'raise 2000', 'bb 200']);
    expect(last(after(hand, 'flop'))).toEqual([null, null, null]);
    expect(last(after(hand, '0 call 3000'))).toEqual(['call 3000', null, 'bet 3000']);
  });

  it('leaves bets in front of the players until the street is over', () => {
    const before = after(hand, '0 call 2000');
    expect(before).toMatchObject({ pot: 6000, collected: 0, toAct: -1 });
    expect(before.seats.map((s) => s.bet)).toEqual([2000, 2000, 2000]);
    const flop = after(hand, 'flop');
    expect(flop).toMatchObject({ pot: 6000, collected: 6000, toAct: 2 });
    expect(flop.seats.map((s) => s.bet)).toEqual([0, 0, 0]);
    expect(after(hand, '2 bet 3000 all-in')).toMatchObject({ pot: 9000, collected: 6000 });
  });

  it('splits side pots off when the bets are collected and empties them as they are paid', () => {
    expect(after(hand, '0 call 3000').pots).toEqual([{ amount: 6000, eligible: [0, 1, 2] }]);
    const shown = after(hand, 'reveal 2');
    expect(shown.pots).toEqual([
      { amount: 6000, eligible: [0, 1, 2] },
      { amount: 6000, eligible: [0, 2] },
    ]);
    expect(shown).toMatchObject({ pot: 12000, collected: 12000 });
    expect(after(hand, 'award 2')).toMatchObject({ pot: 6000, pots: [{ amount: 6000 }], winners: [2] });
    expect(after(hand, 'award 1')).toMatchObject({ pot: 0, pots: [{ amount: 0 }], winners: [1, 2] });
  });

  it('lights up the hand that wins the pot being paid', () => {
    expect(after(hand, 'river').winningCards).toEqual([]);
    expect(names(after(hand, 'award 2').winningCards)).toBe('Kh Kd Jh 9d 7s');
    expect(names(after(hand, 'award 1').winningCards)).toBe('Ah Ad Jh 9d 7s');
    expect(names(after(hand, 'end').winningCards)).toBe('Ah Ad Jh 9d 7s');
  });

  it('lights up every card of a split pot once', () => {
    const split = playHand([DEEP, DEEP], 'a c', { holes: ['Ah Kd', 'As Kc'], board: 'Qc Js 2d 7h 7c' });
    expect(names(after(split, 'award').winningCards).split(' ').sort()).toEqual(
      ['Ah', 'As', 'Kc', 'Kd', '7h', '7c', 'Qc'].sort(),
    );
  });

  it('counts what each seat has won', () => {
    expect(viewAt(hand.config, hand.events, 999).seats.map((s) => s.won)).toEqual([0, 6000, 6000]);
    expect(viewAt(hand.config, hand.events, 999).over).toBe(true);
  });

  it('has no winning cards without a showdown', () => {
    const walk = playHand([DEEP, DEEP, DEEP], 'f f');
    const view = viewAt(walk.config, walk.events, 999);
    expect(view).toMatchObject({ winners: [2], winningCards: [], pot: 0 });
    expect(view.seats[0]).toMatchObject({ folded: true, last: { kind: 'fold', to: 0 } });
    // The hero keeps seeing the folded hand.
    expect(view.seats[0].hole).toEqual(walk.config.seats[0].hole);
    expect(after(walk, 'refund').seats[2]).toMatchObject({ bet: 100, stack: DEEP - 100 });
  });

  it('is fast enough for every step of an animation', () => {
    const checks = ' x x x x x x x x';
    const { config, events } = playHand(new Array<number>(8).fill(DEEP), `c c c c c c c x ${checks.repeat(3)}`);
    const start = performance.now();
    for (let i = 0; i < 200; i++) viewAt(config, events, events.length);
    expect((performance.now() - start) / 200).toBeLessThan(2);
  });
});
