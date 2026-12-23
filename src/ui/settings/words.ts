/** Small pieces of text that the settings share. */

/* ---- places on a slider: a word says more here than a number ---- */

export function glassWord(glass: number): string {
  if (glass < 0.34) return 'Clear';
  return glass > 0.66 ? 'Tinted' : 'Regular';
}

export function exploitWord(strength: number): string {
  if (strength === 0) return 'Not at all';
  if (strength < 0.4) return 'A little';
  if (strength < 0.8) return 'Clearly';
  return strength < 1 ? 'Strongly' : 'All they can';
}

/* ---- backups ---- */

/** "No hands", "1 hand", "1,204 hands" */
export const countOf = (count: number, noun: string): string => `${count === 0 ? 'No' : count.toLocaleString('en')} ${noun}${count === 1 ? '' : 's'}`;

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** "Today", "9 Mar 2026" */
export function dayOf(time: number, now: Date = new Date()): string {
  const day = DAY.format(time);
  return day === DAY.format(now) ? 'Today' : day;
}

/** The store's own errors are written for the player. Anything else is a surprise. */
export const messageOf = (error: unknown): string => (error instanceof Error && error.name === 'BackupError' ? error.message : 'That did not work. Please try again.');
