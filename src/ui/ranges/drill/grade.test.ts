import { describe, expect, it } from 'vitest';
import { classFromName } from '@/poker/cards';
import { afterRaise, chartOf } from '../testing';
import { judge } from './grade';

const [fold, call, raise] = [0, 1, 2];
const trail = afterRaise(
  chartOf('fcr', {
    A5s: { mix: [0.15, 0.25, 0.6], ev: [0, 0.02, 0.03] },
    KTs: { mix: [0, 0.48, 0.52], ev: [0, 0.3, 0.3] },
    QQ: { mix: [0, 0, 1], ev: [0, 2, 3.2] },
    '98s': { mix: [1, 0, 0], ev: [0, -0.02, -0.9] },
    A2o: { mix: [0.01, 0.99, 0], ev: [0, 0.2, -0.4] },
    K9o: { mix: [0, 0.3, 0.7], ev: [0, 0.3, 0.1] },
    '86o': { mix: [0, 0.78, 0.22], ev: [0, 0.11, 0.115] },
    '54s': { mix: [0.89, 0, 0.11], ev: [0, -0.34, 0.01] },
    '77': { mix: [0, 0.96, 0.04], ev: [0, 0.6, 5] },
  }),
);
const answer = (hand: string, choice: number) => judge(trail, classFromName(hand), choice);

describe('judge', () => {
  it('is right to do what balanced play does most', () => {
    expect(answer('A5s', raise)).toEqual({ mark: 'right', cost: 0, best: raise });
    expect(answer('QQ', raise).mark).toBe('right');
  });

  it('takes both halves of an even mix', () => {
    expect(answer('KTs', call).mark).toBe('right');
    expect(answer('KTs', raise).mark).toBe('right');
  });

  it('is fine to do what balanced play does now and then', () => {
    expect(answer('A5s', call)).toEqual({ mark: 'fine', cost: 0, best: call });
    expect(answer('A5s', fold)).toEqual({ mark: 'fine', cost: 0, best: fold });
  });

  it('is fine when it is worth the same', () => {
    expect(answer('98s', call)).toEqual({ mark: 'fine', cost: 0, best: fold });
  });

  it('allows a call as much as the value of a call can be wrong, and other plays less', () => {
    expect(answer('A2o', fold)).toEqual({ mark: 'fine', cost: 0, best: call });
    expect(answer('A2o', raise).mark).toBe('wrong');
  });

  it('names the usual play unless another one is clearly ahead', () => {
    expect(answer('86o', fold)).toEqual({ mark: 'wrong', cost: 0.11, best: call });
    expect(answer('54s', call)).toEqual({ mark: 'wrong', cost: 0.34, best: fold });
    expect(answer('K9o', fold)).toMatchObject({ best: call });
  });

  it('says what a mistake costs compared with the best play', () => {
    expect(answer('QQ', fold)).toEqual({ mark: 'wrong', cost: 3.2, best: raise });
    expect(answer('QQ', call).cost).toBeCloseTo(1.2);
    expect(answer('98s', raise)).toEqual({ mark: 'wrong', cost: 0.9, best: fold });
  });

  it('does not trust the value of a play that never happens', () => {
    // The chart says 5 bb for a raise that balanced play leaves out: it is not held against a fold.
    expect(answer('77', fold)).toEqual({ mark: 'wrong', cost: 0.6, best: call });
    expect(answer('77', raise)).toEqual({ mark: 'fine', cost: 0, best: call });
  });
});
