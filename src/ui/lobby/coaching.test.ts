import { beforeEach, expect, it, vi } from 'vitest';
import type { Leak } from '@/coach/types';
import { sampleSummary } from '@/store/testing';
import { focusOf, tipOf } from './coaching';

const progress = vi.hoisted(() => vi.fn());
vi.mock('@/coach/progress', () => ({ progress }));

const leak = (title: string, tip: string) => ({ title, tip }) as Leak;
beforeEach(() => progress.mockReset());

it('keeps a tip for a whole day, and has another one every day of the week', () => {
  const day = (date: number, hour = 12) => tipOf(new Date(2026, 2, date, hour));
  expect(day(9, 0)).toEqual(day(9, 23));
  expect(new Set(Array.from({ length: 7 }, (_, i) => day(9 + i).title)).size).toBe(7);
  // The clocks change on 29 March in Europe and on 8 March in America.
  expect(day(28).title).not.toBe(day(29, 1).title);
  expect(day(29, 23).title).not.toBe(day(30, 0).title);
});

it('takes the first leak, which is the most expensive one, and only the first sentence about it', () => {
  progress.mockReturnValue({ leaks: [leak('Calling too much', 'Raise to 2.5 big blinds, or fold. The rest is long.'), leak('Another', 'No.')] });
  expect(focusOf([sampleSummary(1)])).toEqual({ kind: 'focus', title: 'Calling too much', text: 'Raise to 2.5 big blinds, or fold.' });
});

it('has nothing to say without a leak', () => {
  progress.mockReturnValue({ leaks: [] });
  expect(focusOf([])).toBeNull();
});

it('works a history out only once', () => {
  progress.mockReturnValue({ leaks: [] });
  const hands = [sampleSummary(1), sampleSummary(2)];
  focusOf(hands);
  focusOf(hands);
  expect(progress).toHaveBeenCalledTimes(1);
  focusOf([...hands, sampleSummary(3)]);
  expect(progress).toHaveBeenCalledTimes(2);
});
