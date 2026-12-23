import { describe, expect, it } from 'vitest';
import { findLeaks } from '@/coach/leaks';
import { sampleHands } from '@/coach/sampleHands';
import { isLeak, leakDecision } from './leakHands';

/** Players with different habits, so that different leaks turn up. */
const PLAYERS = [
  { foldsBigBlind: 0.6, missesCbets: 0.1, slips: 0.02 },
  { foldsBigBlind: 0, missesCbets: 0.8, slips: 0.02 },
  { foldsBigBlind: 0.1, missesCbets: 0.1, slips: 0.3 },
  { foldsBigBlind: 0.4, missesCbets: 0.6, slips: 0.15 },
].map((habits, seed) => sampleHands(1500, seed + 1, () => habits));

describe('leakDecision', () => {
  it('finds hands for every leak the coach names, and they cost about as much as the coach says', () => {
    const seen = new Set<string>();
    for (const hands of PLAYERS) {
      for (const { id, cost } of findLeaks(hands)) {
        seen.add(id);
        expect(isLeak(id), id).toBe(true);
        const costs = hands.flatMap((hand) => {
          const index = leakDecision(id, hand);
          return index < 0 ? [] : [hand.decisions[index].lossBb];
        });
        // The coach leaves out what a bigger leak already explains, so there can be more here, never less.
        const perHundred = (100 * costs.reduce((a, b) => a + b, 0)) / hands.length;
        expect(perHundred, id).toBeGreaterThan(0.8 * cost);
      }
    }
    expect(seen.size).toBeGreaterThan(2);
  });

  it('knows no other leaks', () => {
    expect(isLeak('nonsense')).toBe(false);
    expect(leakDecision('nonsense', PLAYERS[0][0])).toBe(-1);
  });
});
