import { describe, expect, it } from 'vitest';
import { sampleHands } from '@/coach/sampleHands';
import { groupByDay } from './days';
import { isQuiet } from './reading';
import { dayName, shortMoment, startOfDay } from './when';

const at = (year: number, month: number, day: number, hour = 12, minute = 0): number => new Date(year, month - 1, day, hour, minute).getTime();

describe('groupByDay', () => {
  const [one] = sampleHands(1, 1);
  const played = (...times: readonly number[]) => groupByDay(times.map((time, i) => ({ ...one, id: String(i), time })));

  it('cuts at midnight', () => {
    const days = played(at(2026, 12, 2, 0, 5), at(2026, 12, 1, 23, 55), at(2026, 12, 1, 0, 0), at(2026, 11, 28));
    expect(days.map(({ start, hands }) => [dayName(start, at(2026, 12, 2)), hands.length])).toEqual([
      ['Today', 1],
      ['Yesterday', 2],
      ['Saturday', 1],
    ]);
  });

  it('keeps every hand exactly once and in order, and counts the low rows', () => {
    const hands = sampleHands(700, 2).toReversed();
    const days = groupByDay(hands);
    expect(days.flatMap((day) => day.blocks.flatMap((block) => block.hands))).toEqual(hands);
    for (const { blocks } of days) for (const { hands: some, quiet } of blocks) expect(quiet).toBe(some.filter(isQuiet).length);
  });
});

describe('dayName', () => {
  const now = at(2026, 12, 22, 9);
  it('names near days and dates far ones', () => {
    expect(dayName(at(2026, 12, 22, 0, 1), now)).toBe('Today');
    expect(dayName(at(2026, 12, 21, 23, 59), now)).toBe('Yesterday');
    expect(dayName(at(2026, 12, 16), now)).toBe('Wednesday');
    expect(dayName(at(2026, 12, 15), now)).toBe('Tue, December 15');
    expect(dayName(at(2025, 12, 31), now)).toBe('December 31, 2025');
  });

  it('dates a hand from the future, after the clock was set back', () => {
    expect(dayName(at(2026, 12, 25), now)).toBe('Fri, December 25');
  });

  it('has a short form that keeps the time while it helps', () => {
    expect(shortMoment(at(2026, 12, 22, 8), now)).toMatch(/^Today, 0?8:00/);
    expect(shortMoment(at(2026, 12, 21, 8), now)).toMatch(/^Mon, /);
    expect(shortMoment(at(2026, 12, 15, 8), now)).toMatch(/^Dec 15, /);
    expect(shortMoment(at(2025, 12, 31, 8), now)).toBe('Dec 31, 2025');
  });

  it('starts days at midnight', () => {
    expect(startOfDay(at(2026, 12, 22, 23, 59))).toBe(at(2026, 12, 22, 0));
  });
});
