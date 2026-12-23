import { describe, expect, it } from 'vitest';
import { classFromName } from '@/poker/cards';
import type { Position } from '@/poker/types';
import type { Step } from './line';
import { evText, habitsOf, handWords, seatCode, situation, size } from './words';

const fold = (seat: Position): Step => ({ seat, token: 'f', kind: 'fold', toBb: 0, allIn: false });
const call = (seat: Position, toBb: number): Step => ({ seat, token: 'c', kind: 'call', toBb, allIn: false });
const raise = (seat: Position, toBb: number, allIn = false): Step => ({ seat, token: allIn ? 'a' : 'r', kind: 'raise', toBb, allIn });

describe('situation', () => {
  it.each<[string, Step[], Position, string]>([
    ['nobody', [], 'UTG', 'Nobody has acted yet, you are under the gun'],
    ['folds', [fold('LJ'), fold('HJ')], 'CO', 'Everyone before you folded, you are in the cutoff'],
    ['a raise', [fold('LJ'), fold('HJ'), raise('CO', 2.5)], 'BTN', 'Cutoff raised to 2.5, you are on the button'],
    ['callers', [raise('LJ', 2.5), call('HJ', 2.5), call('CO', 2.5)], 'BTN', 'Lojack raised to 2.5, two players called, you are on the button'],
    ['a limp', [call('SB', 1)], 'BB', 'Small blind just called, you are in the big blind'],
    ['a re-raise', [raise('CO', 2.5), fold('BTN'), fold('SB'), raise('BB', 12)], 'CO', 'You raised, big blind re-raised to 12, you are in the cutoff'],
    // Only the last raise has to be paid, and only the last two events matter.
    ['a fourth bet', [raise('CO', 2.5), raise('BTN', 7.5), raise('CO', 19.5)], 'BTN', 'You re-raised, cutoff raised again to 19.5, you are on the button'],
    ['a fourth player in the raising', [raise('CO', 2.5), raise('BTN', 7.5), raise('SB', 19.5), raise('BB', 43)], 'CO', 'Small blind re-raised, big blind re-raised to 43, you are in the cutoff'],
    ['an all-in', [raise('BTN', 2), raise('SB', 20, true), fold('BB')], 'BTN', 'You raised, small blind went all-in, you are on the button'],
    ['the seat after the first by the same name every time', [fold('UTG'), raise('+1', 2.5), raise('LJ', 7.5)], '+1', 'You raised, lojack re-raised to 7.5, you are in the UTG+1 seat'],
    ['the seat after the first when somebody else sits there', [fold('UTG'), raise('+1', 2.5)], 'LJ', 'UTG+1 raised to 2.5, you are in the lojack'],
  ])('tells about %s', (_, steps, hero, text) => {
    // Without the marks that keep "re-raised" and "big blind" on one line.
    expect(situation(steps, hero).join(', ').replaceAll('\u2060', '').replaceAll('\u00a0', ' ')).toBe(text);
  });
});

it('writes on every seat what the sentences call it, as long as that is short', () => {
  expect((['UTG', '+1', 'BTN'] as const).map(seatCode)).toEqual(['UTG', 'UTG+1', 'BTN']);
});

it('says what the letters of a hand stand for', () => {
  expect(['KK', '53s', 'A9o'].map((name) => handWords(classFromName(name)))).toEqual(['pocket kings', 'five-three suited', 'ace-nine offsuit']);
});

describe('numbers', () => {
  it('writes sizes without needless digits', () => {
    expect([2.5, 3, 24.24, 100].map(size)).toEqual(['2.5', '3', '24.2', '100']);
  });

  it('writes the sign of a value, except for nothing', () => {
    expect([0.414, -1.2, 0, -0.004, 12.345].map(evText)).toEqual(['+0.41', '−1.20', '0', '0', '+12.3']);
  });

  it('sums up a range and leaves out what never happens', () => {
    const [folds, raises, jams] = [fold('CO'), raise('CO', 2.5), raise('CO', 20, true)];
    expect(habitsOf([raises, folds], [0.27, 0.73])).toBe('Raises 27%, folds 73%');
    expect(habitsOf([jams, raises, folds], [0.1, 0, 0.9])).toBe('Goes all-in 10%, folds 90%');
  });
});
