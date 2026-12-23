import { describe, expect, it } from 'vitest';
import { progress } from '@/coach/progress';
import { lossPer100 } from './play';
import { costlyStreets, seatCosts, streetCosts } from './spots';
import { decision, hands } from './testHands';

const costs = (...per100: readonly number[]) => per100.map((cost, street) => ({ street: street as 0 | 1 | 2 | 3, per100: cost }));

describe('where the most is given up', () => {
  it('the streets that make up most of the loss are named', () => {
    expect(costlyStreets(costs(1, 1, 1, 7))).toEqual({ streets: [3], share: 0.7 });
    expect(costlyStreets(costs(4, 1, 1, 4))?.streets).toEqual([0, 3]);
    expect(costlyStreets(costs(3, 1, 2, 4))?.streets).toEqual([0, 3]);
  });

  it('no street is blamed when all cost about the same, or nothing', () => {
    expect(costlyStreets(costs(2, 2, 2, 2))).toBeNull();
    expect(costlyStreets(costs(0, 0, 0, 0))).toBeNull();
  });

  it('the streets add up to what is given up in all', () => {
    const played = hands(80, (i) => {
      const decisions = [decision({ street: 0, lossBb: 0.1 }), decision({ street: ((i % 3) + 1) as 1 | 2 | 3, lossBb: i % 7 })];
      return { decisions, lossBb: decisions.reduce((sum, { lossBb }) => sum + lossBb, 0) };
    });
    expect(streetCosts(progress(played)).reduce((sum, { per100 }) => sum + per100, 0)).toBeCloseTo(lossPer100(played));
  });

  it('a seat with a handful of hands is not judged', () => {
    const report = progress([...hands(60, () => ({ position: 'BB', lossBb: 0.5 })), ...hands(7, () => ({ position: 'UTG', lossBb: 9 }))]);
    expect(seatCosts(report)).toEqual({ known: [{ position: 'BB', hands: 60, per100: 50 }], unknown: ['UTG'] });
  });
});
