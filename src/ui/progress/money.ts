/** Money and luck: what came out, what part of it was chance, and how little it says. */
import type { HandSummary } from '@/coach/types';
import { formatAmount, formatAmountWithUnit } from '@/poker/format';
import type { AmountUnits } from '@/poker/format';
import type { Cents } from '@/poker/types';
import type { BalancePoint } from '@/store/types';
import { ENOUGH_HANDS, places } from './play';

type Units = AmountUnits['units'];

/* ---- hands with different blinds, added up ---- */

/** Big blinds as an amount of a table with a big blind of 100, so that both units are written by the same functions. */
const inUnits = (cents: Cents, bb: Cents, units: Units): number => (units === 'bb' ? (100 * cents) / bb : cents);

export const addUp = (hands: readonly HandSummary[], units: Units, read: (hand: HandSummary) => Cents): number =>
  hands.reduce((sum, hand) => sum + inUnits(read(hand), hand.bb, units), 0);

/** From a thousand on without decimals: nobody reads the cents of ten thousand dollars. */
const readable = (sum: number): number => (Math.abs(sum) >= 100_000 ? Math.round(sum / 100) * 100 : sum);

/** "+22.5 bb", "+$12.50", "+$1,250", never torn apart at the end of a line. */
export const written = (sum: number, units: Units, sign = true): string => formatAmountWithUnit(readable(sum), { units, bb: 100 }, { sign }).replace(' ', '\u00a0');
/** For the axis of a chart: "20", "$2,000" */
export const writtenShort = (sum: number, units: Units): string => formatAmount(sum, { units, bb: 100 });

/* ---- result against result without all-in luck ---- */

export interface Results {
  readonly net: readonly number[];
  /** With every pot shared by win chance from the moment nobody could act any more. */
  readonly expected: readonly number[];
  /** When the hand behind each point was played. The first point is the start. */
  readonly times: readonly number[];
}

export function resultsOf(hands: readonly HandSummary[], units: Units): Results {
  const [net, expected] = [[0], [0]];
  for (const hand of hands) {
    net.push(net[net.length - 1] + inUnits(hand.net, hand.bb, units));
    expected.push(expected[expected.length - 1] + inUnits(hand.expectedNet, hand.bb, units));
  }
  const picked = places(net.length);
  return { net: picked.map((i) => net[i]), expected: picked.map((i) => expected[i]), times: picked.map((i) => hands[Math.max(0, i - 1)].time) };
}

/* ---- win rate ---- */

export interface WinRate {
  /** bb per 100 hands. */
  readonly rate: number;
  /** What chance alone does to it, up or down, in 19 of 20 cases. */
  readonly margin: number;
}

/** Results of single hands scatter by about this many bb in no-limit hold'em. */
const USUAL_SPREAD = 9;
/** Big pots are rare. Until some have been played, the usual spread counts like this many hands. */
const USUAL_WEIGHT = 200;

export function winRateOf(hands: readonly HandSummary[]): WinRate | null {
  const n = hands.length;
  if (n < ENOUGH_HANDS) return null;
  const nets = hands.map((hand) => hand.net / hand.bb);
  const mean = nets.reduce((a, b) => a + b, 0) / n;
  const squares = nets.reduce((sum, net) => sum + (net - mean) ** 2, 0);
  const spread = Math.sqrt((squares + USUAL_WEIGHT * USUAL_SPREAD ** 2) / (n + USUAL_WEIGHT));
  return { rate: 100 * mean, margin: (1.96 * 100 * spread) / Math.sqrt(n) };
}

/* ---- worth over time ---- */

/** The curve from a moment on, starting with what the player had right before it. */
export function worthFrom(points: readonly BalancePoint[], time: number): readonly BalancePoint[] {
  const first = points.findIndex((point) => point.time >= time);
  return first < 0 ? points.slice(-1) : points.slice(Math.max(0, first - 1));
}
