import { describe, expect, it } from 'vitest';
import { parseCards } from '@/poker/cards';
import { equities } from '@/poker/equity';
import type { AmountUnits } from '@/poker/format';
import { playHand, type DealOptions } from '@/poker/testing';
import type { Hole } from '@/poker/types';
import { viewAt } from '@/poker/view';
import { ROSTER } from '@/store/bots';
import { company } from '@/ui/friends/testing';
import { sessionWith } from './testing';
import { announcement, chancesOf, resultLine, spoken, statusLine, written } from './words';

const BB: AmountUnits = { units: 'bb', bb: 200 };
const MONEY: AmountUnits = { units: 'money', bb: 200 };
const THREE = [20_000, 20_000, 20_000];
const [ann, sam] = company().people;
const AWAY = [ann, { ...sam, place: 'away' as const }];

const resultOf = (stacks: readonly number[], line: string, options?: DealOptions) => {
  const { config, events } = playHand(stacks, line, options);
  return resultLine(viewAt(config, events, events.length), written(BB));
};

describe('resultLine', () => {
  it('names the hand only when there was a showdown', () => {
    expect(resultOf(THREE, 'c c x | 600 f f')).toBe('Bot 1 wins 3 bb');
    expect(resultOf(THREE, '600 f f')).toBe('You win 2.5 bb');
  });

  it('speaks of the hand the way players do', () => {
    const shown = (hole: string, board: string) => resultOf([20_000, 20_000], 'c x | x x | x x | x x', { holes: [hole, '7s 2c'], board });
    expect(shown('Ah Kd', 'Ac Kh 9d 5s 3c')).toBe('You win 2 bb with two pair');
    expect(shown('Ah Kd', 'Qc Jh Td 5s 3c')).toBe('You win 2 bb with a straight');
    expect(shown('Ah Kd', 'Qc 9h Td 5s 3c')).toBe('You win 2 bb with ace high');
  });

  it('says it plainly when the pot is split', () => {
    const split = resultOf(THREE, 'c c x | x x x | x x x | x x x', { holes: ['2h 3d', '2s 3c', '4s 5c'], board: 'Ac Kh Qd Js Tc' });
    expect(split).toBe('You, Bot 1 and Bot 2 split 3 bb');
  });

  it('tells main and side pot apart', () => {
    const both = resultOf([2_000, 20_000, 20_000], 'a a c', { holes: ['Ah As', 'Kh Ks', 'Qh Qs'], board: '2c 7d 9h 3s 4c' });
    expect(both).toBe('You win 30 bb, Bot 1 wins 180 bb');
  });
});

describe('statusLine', () => {
  const [otis] = ROSTER;
  const people = [{ ...otis, id: 'bot-1', person: true }];
  const FOUR = [20_000, 20_000, 20_000, 20_000];
  const line = (...args: Parameters<typeof sessionWith>) => statusLine(sessionWith(...args), written(BB));

  it('says who is thinking, and what comes next', () => {
    expect(line(playHand(FOUR, '', { button: 1 }))).toBe('Your turn');
    expect(line(playHand(FOUR, '600', { button: 1 }))).toBe('Bot 1 is thinking');
    const { config, events } = playHand(FOUR, '600 f c c', { button: 1 });
    const beforeTheFlop = events.findIndex(({ t }) => t === 'street');
    expect(line(playHand(FOUR, '600 f c c', { button: 1 }), { view: viewAt(config, events, beforeTheFlop) })).toBe('Flop');
  });

  it('waits for people, and lets bots think', () => {
    const hand = playHand(FOUR, '600', { button: 1 });
    expect(line(hand, { bots: people, company: company() })).toBe('Waiting for Bot 1');
    expect(line(hand, { bots: [{ ...otis, id: 'bot-1' }], company: company() })).toBe('Bot 1 is thinking');
  });

  it('names a person who is waited for also when only the result is wanted, and never pretends to play while the line is cut', () => {
    const skipping = (hand: Parameters<typeof sessionWith>[0], more: Parameters<typeof sessionWith>[1]) => statusLine(sessionWith(hand, more), written(BB), true);
    const hand = playHand(FOUR, '600', { button: 1 });
    expect(skipping(hand, { bots: people, company: company() })).toBe('Waiting for Bot 1');
    expect(skipping(hand, { bots: [{ ...otis, id: 'bot-1' }], company: company() })).toBe('Playing it out');
    expect(skipping(hand, { company: company({ isHostHere: false }) })).toBe('Ann is not connected. The table waits until they open or tap the page.');
  });

  it('says what the table has done for the player, unless something else matters more', () => {
    const hand = playHand(FOUR, '600', { button: 1 });
    const played = (more: Parameters<typeof company>[0], at = hand) => line(at, { bots: people, company: company({ playedFor: 'fold', ...more }) });
    expect(played({})).toBe('No answer in time: folded for you');
    expect(played({ playedFor: 'check' })).toBe('No answer in time: checked for you');
    expect(played({ isConnected: false })).toBe('Connecting again…');
    expect(played({}, playHand(FOUR, '', { button: 1 }))).toBe('Your turn');
    expect(played({}, playHand(FOUR, '600 f f f', { button: 1 }))).toBe('You win 2.5 bb');
    expect(played({ people: AWAY })).toBe('Waiting for Bot 1');
  });

  it('says first what holds the table up', () => {
    const hand = playHand(FOUR, '600', { button: 1 });
    expect(line(hand, { company: company({ isConnected: false }) })).toBe('Connecting again…');
    expect(line(hand, { company: company({ isHostHere: false }) })).toBe('Ann is not connected. The table waits until they open or tap the page.');
  });
});

it('chances are whole percents that add up', () => {
  expect(chancesOf({ win: 0.82, tie: 0 })).toEqual([['Win', '82%'], ['Lose', '18%']]);
  expect(chancesOf({ win: 0.605, tie: 0.04 })).toEqual([['Win', '61%'], ['Split', '4%'], ['Lose', '35%']]);
  expect(chancesOf({ win: 0.003, tie: 0 })).toEqual([['Win', '<1%'], ['Lose', '>99%']]);
  expect(chancesOf({ win: 0, tie: 0 })).toEqual([['Win', '0%'], ['Lose', '100%']]);
});

it('three players who hold the same hand split, and none of them loses', () => {
  const [hero] = equities(['Ah 2h', 'Ad 3d', 'As 4s'].map((hole) => parseCards(hole) as unknown as Hole), parseCards('Tc Jh Qd Ks'));
  expect(chancesOf(hero)).toEqual([['Win', '0%'], ['Split', '100%'], ['Lose', '0%']]);
});

describe('announcement', () => {
  it('says that the line is cut, and the turn once more when it is back', () => {
    const turn = (isConnected: boolean) => announcement(sessionWith(playHand(THREE, 'c c x | 600 f'), { company: company({ isConnected }) }), spoken(BB), false);
    expect([turn(false), turn(true)]).toEqual(['Connecting again…', 'Your turn, 3 big blinds to call']);
  });

  it('says what the table has done for the player, but not while they are away', () => {
    const heard = (more: Parameters<typeof company>[0]) => announcement(sessionWith(playHand(THREE, 'c c x | x x x |'), { company: company(more) }), spoken(BB), false);
    expect(heard({ playedFor: 'check' })).toBe('No answer came in time, so the table checked for you');
    expect(heard({ playedFor: 'check', people: AWAY })).toBe('');
  });

  it('says whom the next hand waits for once the player is ready', () => {
    const heard = (more: Parameters<typeof company>[0]) => announcement(sessionWith(playHand(THREE, '600 f f'), { company: company(more) }), spoken(BB), true);
    expect(heard({ waitingFor: ['Ann', 'Cleo'] })).toBe('You win 2.5 big blinds');
    expect(heard({ isReady: true, waitingFor: ['Ann', 'Cleo'] })).toBe('Waiting for Ann and Cleo');
    expect(heard({ isReady: true })).toBe('The next hand is coming');
  });

  it('says that it is the player’s turn and what it costs', () => {
    expect(announcement(sessionWith(playHand(THREE, 'c c x | 600 f')), spoken(BB), false)).toBe('Your turn, 3 big blinds to call');
    expect(announcement(sessionWith(playHand(THREE, 'c c x | 200 f')), spoken(BB), false)).toBe('Your turn, 1 big blind to call');
    expect(announcement(sessionWith(playHand(THREE, 'c c x | 600 f')), spoken(MONEY), false)).toBe('Your turn, $6 to call');
    expect(announcement(sessionWith(playHand(THREE, 'c c x | x x'), { practice: { decision: 1 } }), spoken(BB), false)).toBe('Practice. Your turn, checking is free');
  });

  it('tells how a hand ended only when nobody else has', () => {
    const won = sessionWith(playHand(THREE, '600 f f'));
    expect(announcement(won, spoken(BB), true)).toBe('You win 2.5 big blinds');
    expect(announcement(won, spoken(BB), false)).toBe('');
    expect(announcement(sessionWith(playHand(THREE, '600')), spoken(BB), true)).toBe('');
  });

  it('says when the chips are gone', () => {
    const lost = sessionWith(playHand(THREE, 'f 600 f'), { phase: 'broke' });
    expect(announcement(lost, spoken(BB), false)).toBe('You are out of chips');
    expect(announcement(lost, spoken(BB), true)).toBe('Bot 1 wins 2 big blinds. You are out of chips');
  });
});
