import { describe, expect, it } from 'vitest';
import { chipsFor, MOST_DISCS } from './chipStack';

describe('chipsFor', () => {
  it('stacks the most valuable chips at the bottom', () => {
    expect(chipsFor(200, 200)).toEqual(['red']);
    expect(chipsFor(100, 200)).toEqual(['ivory']);
    expect(chipsFor(700, 200)).toEqual(['red', 'red', 'red', 'ivory']);
    expect(chipsFor(6300, 200)).toEqual(['black', 'green', 'red', 'ivory']);
    expect(chipsFor(20_000, 200)).toEqual(['plum']);
  });

  it('never needs more discs than can be told apart', () => {
    for (const bb of [2, 10, 200, 20_000]) {
      for (let amount = 1; amount < 1500 * bb; amount = Math.ceil(amount * 1.13)) {
        const discs = chipsFor(amount, bb);
        expect(discs.length).toBeGreaterThan(0);
        expect(discs.length).toBeLessThanOrEqual(MOST_DISCS);
      }
    }
  });

  it('shows a chip for the smallest amount and none for nothing', () => {
    expect(chipsFor(1, 200)).toEqual(['ivory']);
    expect(chipsFor(0, 200)).toEqual([]);
  });
});
