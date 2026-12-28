import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { HandReview } from '@/coach/types';
import { seededRng } from '@/poker/cards';
import { act, legal } from '@/poker/rules';
import type { DealOptions } from '@/poker/testing';
import { playHand, randomHand } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import { dockFor, isQueued, queueOptions, type ActDock, type OverDock } from './dockModel';
import { judged, sessionWith } from './testing';

// Blinds are 100/200. With three players and the button in seat 0 the player acts first before the flop and last after it.
const THREE = [20_000, 20_000, 20_000];
const FLOP = 'c c x |';

const actDock = (stacks: readonly number[], line: string, options?: DealOptions): ActDock => {
  const dock = dockFor(sessionWith(playHand(stacks, line, options)));
  if (dock.kind !== 'act') throw new Error(`The dock is in state "${dock.kind}"`);
  return dock;
};

describe('while it is the player’s turn', () => {
  it('names the price, and what share of the pot it needs', () => {
    const { price, sizes } = actDock(THREE, `${FLOP} 600 f`);
    expect(price).toEqual({ need: 600 / 1800, prize: 1200, allIn: false }); // 600 more, for the 600 in the middle, the bet and the call
    expect(sizes?.presets.map(({ label }) => label)).toEqual(['Min', '50%', '75%', '100%', '150%', 'All-in']);
  });

  it('has no price when checking is free, and no sizes when nobody could call a raise', () => {
    expect(actDock(THREE, `${FLOP} x x`).price).toBeNull();
    const facingAllIn = actDock([20_000, 20_000], 'c x | a');
    expect(facingAllIn.sizes).toBeNull();
    expect(facingAllIn.price?.allIn).toBe(true);
  });

  it('counts only the chips a short stack can win', () => {
    // 1000 behind against a bet of 5000: most of it is not for this player.
    expect(actDock([1200, 20_000, 20_000], `${FLOP} 5000 f`).price).toEqual({ need: 1000 / 2600, prize: 1600, allIn: true });
    // The big blind is all-in for 60, but the price stays 200. The small blind has 100 in, so 100 are at stake and the rest would come back.
    expect(actDock([20_000, 20_000, 60], '').price).toEqual({ need: 100 / 260, prize: 160, allIn: false });
  });

  it('is a new dock for every decision', () => {
    expect(actDock(THREE, '').id).not.toBe(actDock(THREE, '600 1800 f').id);
  });
});

describe('while others act', () => {
  const FOUR = [20_000, 20_000, 20_000, 20_000];

  it('offers to decide ahead, for the price on the table', () => {
    // The button is in seat 1, so seat 0 comes right before it.
    const hand = playHand(FOUR, '', { button: 1 });
    expect(hand.toAct).toBe(0);
    expect(dockFor(sessionWith(playHand(FOUR, '600', { button: 1 })))).toEqual({ kind: 'wait', price: 0, queued: null });
    const raisedBehind = sessionWith(playHand(FOUR, '600 1800', { button: 1 }), { queued: { kind: 'call-any' } });
    expect(dockFor(raisedBehind)).toEqual({ kind: 'wait', price: 1200, queued: { kind: 'call-any' } });
  });

  it('only watches while the last opponents think about all of their chips', () => {
    const big = [40_000, 20_000];
    expect(dockFor(sessionWith(playHand(big, '20000')))).toMatchObject({ kind: 'watch', folded: false });
    expect(dockFor(sessionWith(playHand(big, '19000')))).toMatchObject({ kind: 'wait' });
  });

  it('only watches after a fold, and when all chips are in', () => {
    expect(dockFor(sessionWith(playHand(THREE, 'f')))).toEqual({ kind: 'watch', folded: true, chance: null });
    const chance = { equity: 0.62, win: 0.6, tie: 0.04 };
    const allIn = sessionWith(playHand([20_000, 20_000], 'a c'), { phase: 'playing', runout: { 0: chance, 1: { equity: 0.38, win: 0.36, tie: 0.04 } } });
    expect(dockFor(allIn)).toEqual({ kind: 'watch', folded: false, chance });
  });
});

describe('at any moment of any hand', () => {
  /** Whether the player gets another turn if all others put in as much as they can. */
  function canHaveATurn(hand: HandState): boolean {
    let state = hand;
    for (let options = legal(state); options && state.toAct !== 0; options = legal(state)) {
      const { raise, call, check } = options;
      state = act(state, raise ? { kind: raise.kind, to: raise.max } : (call ?? check)!);
    }
    return state.toAct === 0;
  }

  it('there is exactly one thing to do', async () => {
    await fc.assert(
      fc.property(fc.integer(), (seed) => {
        for (const hand of randomHand(seededRng(seed))) {
          const { kind } = dockFor(sessionWith(hand));
          expect(kind).toBe(hand.over ? 'over' : hand.toAct === 0 ? 'act' : canHaveATurn(hand) ? 'wait' : 'watch');
        }
      }),
      { numRuns: 60 },
    );
  });

  it('a call never needs more than half of the pot, and sizes only exist where a raise does', async () => {
    await fc.assert(
      fc.property(fc.integer(), (seed) => {
        for (const hand of randomHand(seededRng(seed)).filter(({ toAct }) => toAct === 0)) {
          const { legal, price, sizes } = dockFor(sessionWith(hand)) as ActDock;
          expect(price === null).toBe(legal.toCall === 0);
          if (price) expect(price.need).toBeGreaterThan(0);
          if (price) expect(price.need).toBeLessThanOrEqual(0.5);
          expect(sizes === null).toBe(legal.raise === null);
          expect(sizes?.presets.at(-1)?.to).toBe(legal.raise?.max);
        }
      }),
      { numRuns: 60 },
    );
  });

  it('waits for the engine', () => {
    const loading = { ready: false, progress: 0.4, error: null };
    expect(dockFor(sessionWith(playHand(THREE, ''), { phase: 'loading', loading }))).toEqual({ kind: 'loading', progress: 0.4 });
    expect(dockFor(sessionWith(playHand(THREE, ''), { hand: null, view: null }))).toEqual({ kind: 'loading', progress: 0 });
  });
});

describe('after the hand', () => {
  const hand = playHand(THREE, `${FLOP} x x 400 1200 f c | x a f`); // preflop call, bet, call, all-in
  const review = { decisions: [0, 1, 2, 3].map((index) => judged(index)) } as unknown as HandReview;
  const over = (more: Parameters<typeof sessionWith>[1]) => dockFor(sessionWith(hand, more)) as OverDock;

  it('has a mark for every decision, with the verdicts as they come in', () => {
    const early = over({ live: [judged(1)] });
    expect(early.marks.map(({ index, street, decision }) => [index, street, decision?.facts.index])).toEqual([
      [0, 0, undefined],
      [1, 1, 1],
      [2, 1, undefined],
      [3, 2, undefined],
    ]);
    expect(early.isReviewing).toBe(true);
    const ready = over({ review });
    expect(ready.isReviewing).toBe(false);
    expect(ready.marks.every(({ decision }) => decision !== null)).toBe(true);
  });

  it('leaves out what was decided before practice began', () => {
    expect(over({ practice: { decision: 2 } }).marks.map(({ index }) => index)).toEqual([2, 3]);
  });

  it('offers a full buy-in only to a player without chips', () => {
    expect(over({}).rebuy).toBeNull();
    expect(over({ phase: 'broke' }).rebuy).toBe(20_000);
  });
});

describe('deciding ahead', () => {
  it('offers a check when it costs nothing and a call for the exact price otherwise', () => {
    expect(queueOptions(0).map(({ queued }) => queued.kind)).toEqual(['check-fold', 'check', 'call-any']);
    expect(queueOptions(600)[1]).toEqual({ queued: { kind: 'call', price: 600 }, words: 'Call', amount: 600 });
  });

  it('marks what has been chosen, a call only at its price', () => {
    expect(isQueued({ kind: 'call', price: 600 }, { kind: 'call', price: 600 })).toBe(true);
    expect(isQueued({ kind: 'call', price: 900 }, { kind: 'call', price: 600 })).toBe(false);
    expect(isQueued({ kind: 'check' }, { kind: 'check-fold' })).toBe(false);
    expect(isQueued({ kind: 'check' }, null)).toBe(false);
  });
});
