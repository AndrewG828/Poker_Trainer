/** One line in words above each chart: what it says, so that nobody has to work it out. */
import { listed } from '@/coach/words';
import type { StatLine } from '@/coach/types';
import { formatBb, formatPercent } from '@/poker/format';
import type { NumberStyle } from '@/poker/format';
import { SEAT_NAMES } from '@/poker/seatNames';
import { onStreet } from '@/ui/hands/reading';
import type { WinRate } from './money';
import type { Change, Costliest, Trend } from './play';
import type { costlyStreets, SeatCost } from './spots';

const TRENDS: Readonly<Record<Trend, readonly [compared: string, split: string]>> = {
  better: ['Better than', 'Getting better'],
  'maybe-better': ['Perhaps better than', 'Perhaps getting better'],
  same: ['No clear change from', 'No clear trend'],
  'maybe-worse': ['Perhaps worse than', 'Perhaps getting worse'],
  worse: ['Worse than', 'Getting worse'],
};

/** "6.3", "−38.2", "271": from a hundred on without the tenths. */
export function bbs(bb: number, style: NumberStyle = {}): string {
  const isBig = Math.abs(bb) >= 99.95; // which the tenths would write as "100.0"
  return formatBb(100 * (isBig ? Math.round(bb) : bb), 100, { ...style, fixed: style.fixed && !isBig });
}
/** "6.3 bb", never torn apart at the end of a line. */
export const inBb = (bb: number): string => `${bbs(bb)}\u00a0bb`;
/** The same in a column, where the points should stand below each other: "5.0 bb". */
export const inBbColumn = (bb: number): string => `${bbs(bb, { fixed: true })}\u00a0bb`;

/** `isOwn`: they were all played for the bankroll. */
export function missingWords(missing: number, isOwn = true): string {
  if (missing === 0) return '';
  const its = missing === 1 ? 'its' : 'their';
  return `. ${missing.toLocaleString('en-US')} not reviewed yet, so ${isOwn ? `only ${its} money counts` : `${its} decisions do not count yet`}.`;
}

export const luckWords = (missing: number): string =>
  `Once somebody is all in, your share of the pot is your win chance at that moment. The second line counts that share, not who won.${
    missing === 0 ? '' : ` Both lines leave out the ${missing === 1 ? 'one hand that is' : `${missing.toLocaleString('en-US')} hands that are`} not reviewed yet.`
  }`;

/** In two parts, because the first one is set in bold. */
export function changeWords({ trend, now, before, hands, isSplit }: Change): readonly [string, string] {
  const [compared, split] = TRENDS[trend];
  return isSplit
    ? [split, `: ${inBb(before)} in the older half of these hands, ${inBb(now)} in the newer half`]
    : [compared, ` the ${hands.toLocaleString('en-US')} hands before (${inBb(before)})`];
}

const GRADES = { inaccuracy: 'Inaccuracies', mistake: 'Mistakes', blunder: 'Blunders', best: '', good: '' };

export const gradeWords = (costliest: Costliest | null): string =>
  costliest
    ? `${GRADES[costliest.grade]} are ${costliest.decisions} of your decisions and ${formatPercent(costliest.loss)} of what you give up`
    : 'You gave nothing away';

/** What chance alone would hardly do: the sign of the win rate is known, or it is not. */
export function winRateWords({ rate, margin }: WinRate): string {
  if (rate - margin > 0) return 'You are winning, and not just by luck';
  if (rate + margin < 0) return 'You are losing, and not just by bad luck';
  return 'Too early to say whether you win or lose';
}

const OFF: Readonly<Record<string, readonly [high: string, low: string]>> = {
  vpip: ['play too many hands', 'play too few hands'],
  pfr: ['raise too much before the flop', 'raise too little before the flop'],
  threeBet: ['re-raise too often', 're-raise too rarely'],
  foldToThreeBet: ['fold too much to re-raises', 'fold too little to re-raises'],
  cbet: ['make too many continuation bets', 'make too few continuation bets'],
  foldToCbet: ['fold too much to continuation bets', 'fold too little to continuation bets'],
  aggression: ['bet and raise too much after the flop', 'bet and raise too little after the flop'],
};

export function statWords(stats: readonly StatLine[]): string {
  const off = stats.flatMap(({ key, signal }) => (key in OFF && signal.startsWith('too') ? [OFF[key][signal === 'too-high' ? 0 : 1]] : []));
  return off.length > 0 ? `You ${listed(off.slice(0, 2))}${off.length > 2 ? ', among other things' : ''}` : 'Nothing is clearly off balance';
}

export function streetWords(costly: ReturnType<typeof costlyStreets>): string {
  if (!costly) return 'No street costs clearly more than the others';
  return `${formatPercent(costly.share)} of it happens ${listed(costly.streets.map(onStreet))}`;
}

export function seatWords(seats: readonly SeatCost[]): string {
  const most = seats.reduce<SeatCost | null>((a, b) => (a && a.per100 >= b.per100 ? a : b), null);
  return most && most.per100 >= 0.1 ? `So far you give up most ${SEAT_NAMES[most.position].at}` : 'You give up next to nothing in any seat';
}
