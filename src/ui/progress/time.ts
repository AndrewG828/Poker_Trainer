/** Times on the axes of the charts. */
import { dayName, shortDate, startOfDay, timeOfDay } from '@/ui/hands/when';

/** "since 9:41 PM", "since yesterday", "since Dec 1" */
export function since(time: number, now: number): string {
  const day = dayName(time, now);
  if (day === 'Today') return `since ${timeOfDay(time)}`;
  return `since ${day === 'Yesterday' ? 'yesterday' : shortDate(time, now)}`;
}

/** Names the points of a chart, which are counted from 0: by day, or by the clock when all of them are from one day. */
export function named(times: readonly number[], now: number): (point: number) => string {
  const isOneDay = startOfDay(times[0]) === startOfDay(times[times.length - 1]);
  return (point) => (isOneDay ? timeOfDay(times[point]) : shortDate(times[point], now));
}

/** 0, 1, 2 …: hands stand side by side, however long the player was away between them. */
export const evenly = (points: readonly unknown[]): readonly number[] => points.map((_, i) => i);
