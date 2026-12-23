/** What the seats are called: one table for every screen, for the coach and for screen readers. */
import type { Position } from './types';

interface SeatNames {
  /** On the table, in lists and in charts: "CO" */
  readonly short: string;
  /** Inside a sentence: "cutoff" */
  readonly long: string;
  /** At the start of one, or alone in a row: "Cutoff" */
  readonly title: string;
  /** For screen readers, which spell out what is not a word: "cutoff" */
  readonly spoken: string;
  /** "in the cutoff" */
  readonly at: string;
  /** "from the cutoff" */
  readonly from: string;
}

const named = (short: string, long: string, others: Partial<SeatNames> = {}): SeatNames => ({
  short,
  long,
  title: long.charAt(0).toUpperCase() + long.slice(1),
  spoken: long,
  at: `in the ${long}`,
  from: `from the ${long}`,
  ...others,
});

/** In the order in which they act before the flop. */
export const SEAT_NAMES: Readonly<Record<Position, SeatNames>> = {
  UTG: named('UTG', 'under the gun', { at: 'under the gun', from: 'under the gun' }),
  // "Early position" would be easier, but that is two seats, and each of them has a chart of its own.
  '+1': named('UTG+1', 'UTG+1', { spoken: 'under the gun plus one', at: 'in the UTG+1 seat', from: 'from the UTG+1 seat' }),
  LJ: named('LJ', 'lojack'),
  HJ: named('HJ', 'hijack'),
  CO: named('CO', 'cutoff'),
  BTN: named('BTN', 'button', { at: 'on the button' }),
  SB: named('SB', 'small blind'),
  BB: named('BB', 'big blind'),
};
