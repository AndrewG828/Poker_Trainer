import { describe, expect, it } from 'vitest';
import { findLeaks, isFreeLeak } from '@/coach/leaks';
import { sampleHands } from '@/coach/sampleHands';
import type { DecisionSummary, HandSummary } from '@/coach/types';
import { decision, hand, hands } from '@/ui/progress/testHands';
import { isLeak, leakDecision } from './leakHands';

/** Players with different habits, so that different leaks turn up. */
const PLAYERS = [
  { foldsBigBlind: 0.6, missesCbets: 0.1, slips: 0.02 },
  { foldsBigBlind: 0, missesCbets: 0.8, slips: 0.02 },
  { foldsBigBlind: 0.1, missesCbets: 0.1, slips: 0.3 },
  { foldsBigBlind: 0.4, missesCbets: 0.6, slips: 0.15 },
].map((habits, seed) => sampleHands(1500, seed + 1, () => habits));

const shown = (id: string, all: readonly HandSummary[]): readonly DecisionSummary[] =>
  all.flatMap((one) => {
    const index = leakDecision(id, one);
    return index < 0 ? [] : [one.decisions[index]];
  });

describe('leakDecision', () => {
  it('finds hands for every leak the coach names, and they cost about as much as the coach says', () => {
    const seen = new Set<string>();
    for (const all of PLAYERS) {
      for (const { id, cost } of findLeaks(all)) {
        seen.add(id);
        expect(isLeak(id), id).toBe(true);
        // The coach leaves out what a bigger leak already explains, so there can be more here, never less.
        const perHundred = (100 * shown(id, all).reduce((sum, d) => sum + d.lossBb, 0)) / all.length;
        expect(perHundred, id).toBeGreaterThan(0.8 * cost);
      }
    }
    expect(seen.size).toBeGreaterThan(2);
  });

  it('shows a habit that has cost nothing so far by the decisions furthest from balanced play', () => {
    const onFlop = (did: DecisionSummary['did'], fold: number) =>
      decision({ street: 1, spot: 'vs-bet', position: 'BB', did, gto: { fold, passive: 1 - fold, aggressive: 0 } });
    // Three of four times folded, half of the time would be right. Folding was part of the mix every time.
    const all = hands(100, (i) => ({ decisions: [onFlop(i % 4 ? 'fold' : 'passive', i % 2 ? 0.6 : 0.4)] }));
    const [leak] = findLeaks(all);
    expect(leak).toMatchObject({ id: 'overfold-flop-free', cost: 0 });
    expect(isFreeLeak(leak.id)).toBe(true);
    expect(shown(leak.id, all)).toHaveLength(75);
    expect(leakDecision(leak.id, hand({ decisions: [onFlop('fold', 0.6), onFlop('fold', 0.2), onFlop('passive', 0)] }))).toBe(1);
    // As good as always the right fold: that says nothing about a habit.
    expect(leakDecision(leak.id, hand({ decisions: [onFlop('fold', 0.95)] }))).toBe(-1);
  });

  it('opens a hand at the decision that cost the most', () => {
    const fold = (lossBb: number) => decision({ street: 2, spot: 'vs-raise', did: 'fold', gto: { fold: 0, passive: 1, aggressive: 0 }, lossBb });
    const costs = [0.4, 1.2, 0.8].map(fold);
    expect(leakDecision('overfold-turn', hand({ decisions: costs }))).toBe(1);
    expect(leakDecision('overfold-turn', hand({ decisions: costs, practice: true }))).toBe(-1);
    expect(leakDecision('overfold-river', hand({ decisions: costs }))).toBe(-1);
  });

  it('knows no other leaks', () => {
    expect(isLeak('nonsense')).toBe(false);
    expect(leakDecision('nonsense', PLAYERS[0][0])).toBe(-1);
  });
});
