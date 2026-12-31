import { describe, expect, it } from 'vitest';
import { adviceAgainst, seenOf } from './opponent';

const SIX = 6;
const seen = (hands: number, entered: number, raised: number, bets = 0, calls = 0) => ({ hands, entered, raised, bets, calls });

describe('seenOf', () => {
  it('has no shares before the first hand and no ratio before the first call', () => {
    expect(seenOf(seen(0, 0, 0))).toEqual({ hands: 0, enters: null, raises: null, betsPerCall: null });
    expect(seenOf(seen(40, 10, 8, 6, 4))).toEqual({ hands: 40, enters: 0.25, raises: 0.2, betsPerCall: 1.5 });
  });
});

describe('adviceAgainst', () => {
  it('waits until there is something to go by', () => {
    expect(adviceAgainst(seen(0, 0, 0), SIX)).toMatch(/^No hands seen yet/);
    expect(adviceAgainst(seen(14, 14, 14), SIX)).toMatch(/^Too few hands/);
  });

  it('has no style to name when a friend sits there', () => {
    for (const hands of [0, 14]) expect(adviceAgainst(seen(hands, hands, hands), SIX, true)).not.toMatch(/style/);
  });

  it('answers each habit with the right plan', () => {
    expect(adviceAgainst(seen(50, 25, 3, 4, 20), SIX)).toMatch(/bet your good hands bigger/); // comes along with everything
    expect(adviceAgainst(seen(50, 25, 21, 30, 8), SIX)).toMatch(/call them down/); // raises everything
    expect(adviceAgainst(seen(50, 5, 5), SIX)).toMatch(/steal the blinds/);
    expect(adviceAgainst(seen(50, 12, 10, 20, 4), SIX)).toMatch(/call a little wider/);
    expect(adviceAgainst(seen(50, 12, 6, 4, 12), SIX)).toMatch(/value bets/i);
    expect(adviceAgainst(seen(50, 12, 10, 9, 6), SIX)).toMatch(/look balanced/);
  });

  it('knows that fewer players make more hands playable', () => {
    expect(adviceAgainst(seen(50, 36, 30), 2)).toMatch(/look balanced/);
    expect(adviceAgainst(seen(50, 36, 30), 8)).toMatch(/too many hands/);
  });
});
