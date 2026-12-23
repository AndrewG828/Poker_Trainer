import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { act, createHand, legal, positionOf } from '@/poker/rules';
import { deal } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import { betsAfter, orderOf, potAfter, raisesIn, stepsOf, waitingAfter } from './line';
import { afterRaise, chartOf } from './testing';

const BB = 200;

/** The same line with the real rules, every raise as small as possible. Null when one of its actions is not allowed. */
function playLine(players: number, line: string): HandState | null {
  let state = createHand(deal(Array<number>(players).fill(1000 * BB), { sb: BB / 2, bb: BB }));
  for (const token of line) {
    const options = legal(state);
    if (!options || state.street > 0) return null;
    const { fold, check, call, raise } = options;
    // Where nobody has raised the big blind can only check. Whose turn it is next does not depend on that.
    const action = token === 'f' ? (fold ?? check) : token === 'c' ? (check ?? call) : raise && { kind: raise.kind, to: token === 'a' ? raise.max : raise.min };
    if (!action) return null;
    state = act(state, action);
  }
  return state;
}

describe('waitingAfter', () => {
  it('names the seats in order of action', () => {
    expect(orderOf(6)).toEqual(['LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
    expect(orderOf(3)).toEqual(['BTN', 'SB', 'BB']);
    expect(orderOf(2)).toEqual(['BTN', 'BB']);
    expect(waitingAfter(6, 'ff')).toEqual(['CO', 'BTN', 'SB', 'BB']);
    expect(waitingAfter(6, 'ffrfr')).toEqual(['BB', 'CO']);
  });

  it('ends with the betting and refuses what cannot be played', () => {
    expect(waitingAfter(6, 'fffff')).toEqual([]);
    expect(waitingAfter(2, 'rc')).toEqual([]);
    expect(waitingAfter(2, 'aa')).toBeNull();
    expect(waitingAfter(2, 'rcf')).toBeNull();
    expect(waitingAfter(6, 'fx')).toBeNull();
  });

  it('agrees with the rules of the game', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 2, max: 8 }), fc.array(fc.constantFrom('f', 'f', 'c', 'r', 'a'), { maxLength: 14 }), (players, tokens) => {
        const line = tokens.join('');
        const waiting = waitingAfter(players, line);
        const state = playLine(players, line);
        if (!state) {
          expect(waiting).toBeNull();
          return;
        }
        const seat = state.street === 0 && !state.over ? positionOf(state.config, state.toAct) : undefined;
        expect(waiting?.[0]).toBe(seat);
      }),
      { numRuns: 600 },
    );
  });
});

describe('a trail', () => {
  const trail = afterRaise(chartOf('fcr', {}));

  it('tells who did what', () => {
    expect(stepsOf(trail).map(({ seat, kind, toBb }) => `${seat} ${kind} ${toBb}`)).toEqual(['LJ fold 0', 'HJ fold 0', 'CO raise 2.5']);
    expect(raisesIn('ffrfra')).toBe(3);
  });

  it('counts the blinds and the bets', () => {
    expect(betsAfter(trail)).toEqual({ SB: 0.5, BB: 1, CO: 2.5 });
    expect(potAfter(trail)).toBe(4);
    const headsUp = [chartOf('fcr', {}, { players: 2, line: '', position: 'BTN' })];
    expect(betsAfter(headsUp)).toEqual({ BTN: 0.5, BB: 1 });
  });
});
