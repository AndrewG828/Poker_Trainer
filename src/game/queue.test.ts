import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { seededRng } from '@/poker/cards';
import { legal } from '@/poker/rules';
import { playHand, randomHand } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import { viewAt } from '@/poker/view';
import { answerWith, canBeAsked, fits, isForOneStreet, priceOn } from './queue';
import type { Queued } from './types';

const viewOf = ({ config, events }: HandState) => viewAt(config, events, events.length);

const CHECK: Queued = { kind: 'check' };
const CHECK_FOLD: Queued = { kind: 'check-fold' };
const CALL_ANY: Queued = { kind: 'call-any' };
const call = (price: number): Queued => ({ kind: 'call', price });

describe('the price on screen', () => {
  it('is what the rules ask for, in every spot of random hands', async () => {
    await fc.assert(
      fc.property(fc.integer(), (seed) => {
        for (const state of randomHand(seededRng(seed))) {
          if (state.toAct === 0) expect(priceOn(viewOf(state))).toBe(legal(state)!.toCall);
        }
      }),
      { numRuns: 300 },
    );
  });
});

describe('whether the player can still be asked', () => {
  it('is never denied before a decision that really comes', async () => {
    await fc.assert(
      fc.property(fc.integer(), (seed) => {
        const states = randomHand(seededRng(seed));
        const { config, events } = states.at(-1)!;
        const lastTurn = events.findLastIndex((e) => e.t === 'action' && e.seat === 0);
        const blinds = events.filter((e) => e.t === 'post').length;
        for (let cursor = blinds; cursor <= lastTurn; cursor++) expect(canBeAsked(viewAt(config, events, cursor))).toBe(true);
      }),
      { numRuns: 300 },
    );
  });

  it('ends with a fold, an all-in, and when nobody else has chips and nothing is left to pay', () => {
    expect(canBeAsked(viewOf(playHand([20_000, 20_000, 20_000], 'f')))).toBe(false);
    expect(canBeAsked(viewOf(playHand([20_000, 40_000, 40_000], 'a')))).toBe(false);
    // The opponents may call, but nobody can raise the player any more.
    expect(canBeAsked(viewOf(playHand([20_000, 5_000], '5000')))).toBe(false);
    expect(canBeAsked(viewOf(playHand([20_000, 5_000, 6_000], '6000 c')))).toBe(false);
    expect(canBeAsked(viewOf(playHand([20_000, 5_000, 6_020], '6000 c')))).toBe(true);
    // The opponent is all-in: one more price to pay …
    const shoved = playHand([20_000, 20_000], 'c a');
    expect(canBeAsked(viewOf(shoved))).toBe(true);
    // … or not even that, once the last opponent with chips has called with all of them.
    const called = playHand([20_000, 5_000], '5000 c');
    expect(called.toAct).toBe(-1);
    expect(canBeAsked(viewOf(called))).toBe(false);
  });
});

describe('decisions made ahead', () => {
  // The button is the player; the big blind has raised to 600.
  const raised = playHand([20_000, 20_000], 'c 600');
  const quiet = playHand([20_000, 20_000], 'c x | x');

  it('fit the price that is on screen', () => {
    expect(fits(CHECK, viewOf(quiet))).toBe(true);
    expect(fits(CHECK, viewOf(raised))).toBe(false);
    expect(fits(call(400), viewOf(raised))).toBe(true);
    expect(fits(call(300), viewOf(raised))).toBe(false);
    expect(fits(call(0), viewOf(quiet))).toBe(false);
    expect([CHECK_FOLD, CALL_ANY].every((q) => fits(q, viewOf(quiet)) && fits(q, viewOf(raised)))).toBe(true);
  });

  it('become an action, or nothing when the price is another one', () => {
    const [free, paid] = [legal(quiet)!, legal(raised)!];
    expect(answerWith(CHECK_FOLD, free)).toEqual({ kind: 'check', to: 0 });
    expect(answerWith(CHECK_FOLD, paid)).toEqual({ kind: 'fold', to: 200 });
    expect(answerWith(CHECK, free)).toEqual({ kind: 'check', to: 0 });
    expect(answerWith(CHECK, paid)).toBeNull();
    expect(answerWith(call(400), paid)).toEqual({ kind: 'call', to: 600 });
    expect(answerWith(call(200), paid)).toBeNull();
    expect(answerWith(CALL_ANY, paid)).toEqual({ kind: 'call', to: 600 });
    expect(answerWith(CALL_ANY, free)).toEqual({ kind: 'check', to: 0 });
  });

  it('are meant for one street when they are about a price', () => {
    expect([CHECK, call(400), CHECK_FOLD, CALL_ANY].map(isForOneStreet)).toEqual([true, true, false, false]);
  });
});
