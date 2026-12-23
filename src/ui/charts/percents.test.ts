import { array, assert, double, property } from 'fast-check';
import { describe, expect, it } from 'vitest';
import { formatMix, mixPercents } from './percents';

const total = (percents: readonly number[]) => percents.reduce((sum, percent) => sum + percent, 0);

describe('percents of one whole', () => {
  it('add up to 100 and are never off by a full point', async () => {
    await assert(
      property(array(double({ min: 0, max: 1, noNaN: true }), { minLength: 1, maxLength: 9 }), (parts) => {
        const sum = total(parts);
        const percents = mixPercents(parts);
        expect(total(percents)).toBe(sum > 0 ? 100 : 0);
        percents.forEach((percent, i) => expect(Math.abs(percent - (sum > 0 ? (parts[i] / sum) * 100 : 0))).toBeLessThan(1));
      }),
    );
  });

  it('give the missing points to those that lost most', () => {
    expect(mixPercents([0.445, 0.555])).toEqual([45, 55]);
    expect(mixPercents([0.334, 0.333, 0.333])).toEqual([34, 33, 33]);
    expect(mixPercents([0.146, 0.147, 0.707])).toEqual([14, 15, 71]);
    expect(mixPercents([0.29, 0.57, 0.14])).toEqual([29, 57, 14]);
  });

  it('are none where there is nothing', () => {
    expect(mixPercents([])).toEqual([]);
    expect(formatMix([0, 0])).toEqual(['0%', '0%']);
  });

  it('never read as certain when they are not', () => {
    expect(formatMix([0.996, 0.004])).toEqual(['>99%', '<1%']);
    expect(formatMix([1, 0])).toEqual(['100%', '0%']);
    expect(formatMix([0.5, 0.496, 0.004])).toEqual(['50%', '50%', '<1%']);
  });
});
