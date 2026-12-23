import { describe, expect, it } from 'vitest';
import type { HandReview } from '@/coach/types';
import { liveVerdict, opensItself } from './review';
import { judged } from './testing';

const reviewOf = (...decisions: readonly ReturnType<typeof judged>[]) => ({ decisions }) as unknown as HandReview;
const EASY = judged(0, { trivial: true });
const FINE = judged(1);
const WRONG = judged(2, { grade: 'mistake', free: false });

describe('opensItself', () => {
  it('after mistakes, after every real decision, or never', () => {
    expect(opensItself(reviewOf(EASY, FINE), 'mistakes')).toBe(false);
    expect(opensItself(reviewOf(EASY, FINE, WRONG), 'mistakes')).toBe(true);
    expect(opensItself(reviewOf(EASY), 'every')).toBe(false);
    expect(opensItself(reviewOf(EASY, FINE), 'every')).toBe(true);
    expect(opensItself(reviewOf(WRONG), 'off')).toBe(false);
    expect(opensItself(reviewOf(), 'every')).toBe(false);
  });
});

describe('liveVerdict', () => {
  it('is about the last decision only', () => {
    expect(liveVerdict([EASY, FINE, WRONG], 3, 'mistakes')).toBe(WRONG);
    expect(liveVerdict([EASY, FINE], 2, 'mistakes')).toBeNull();
    expect(liveVerdict([EASY, FINE], 2, 'every')).toBe(FINE);
    expect(liveVerdict([EASY, WRONG], 4, 'every')).toBeNull(); // still thinking about the fourth
    expect(liveVerdict([], 0, 'every')).toBeNull();
    expect(liveVerdict([WRONG], 3, 'off')).toBeNull();
  });
});
