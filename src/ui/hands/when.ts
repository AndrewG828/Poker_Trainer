/** Days and times in words. English like the rest of the app, but with the clock the player's device uses. */

const DAY = 86_400_000;

const isClock12 = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12 === true;
const clock = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hourCycle: isClock12 ? 'h12' : 'h23' });
const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long' });
const shortWeekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
const dayAndMonth = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'long', day: 'numeric' });
const withYear = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const shortWithYear = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export const startOfDay = (time: number): number => new Date(time).setHours(0, 0, 0, 0);

const isSameYear = (a: number, b: number): boolean => new Date(a).getFullYear() === new Date(b).getFullYear();
/** Whole days between two moments by the calendar. Rounded, because a day can have 23 or 25 hours. */
const daysBetween = (time: number, now: number): number => Math.round((startOfDay(now) - startOfDay(time)) / DAY);

/** "Today", "Yesterday", "Thursday", "Tue, December 1", "November 3, 2025" */
export function dayName(time: number, now: number): string {
  const days = daysBetween(time, now);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7) return weekday.format(time);
  return (isSameYear(time, now) ? dayAndMonth : withYear).format(time);
}

/** "9:41 PM" or "21:41" */
export const timeOfDay = (time: number): string => clock.format(time);

/** "Dec 1", "Nov 3, 2025": for axes and other narrow places. */
export const shortDate = (time: number, now: number): string => (isSameYear(time, now) ? short : shortWithYear).format(time);

/** "Today, 21:41", "Thursday, 21:41", "Dec 1, 21:41" */
export function moment(time: number, now: number): string {
  const day = daysBetween(time, now) < 7 && time <= now ? dayName(time, now) : shortDate(time, now);
  return `${day}, ${timeOfDay(time)}`;
}

/** "Today, 21:41", "Thu, 21:41", "Dec 1, 21:41", "Nov 3, 2025": the same for a title between buttons. */
export function shortMoment(time: number, now: number): string {
  if (!isSameYear(time, now)) return shortDate(time, now);
  const days = daysBetween(time, now);
  const day = days === 0 ? 'Today' : days > 0 && days < 7 ? shortWeekday.format(time) : shortDate(time, now);
  return `${day}, ${timeOfDay(time)}`;
}
