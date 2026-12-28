/** How well the player plays, from the summaries of all hands. */
import type { Position, Street } from '@/poker/types';
import { findLeaks } from './leaks';
import { Count, deviation, ENOUGH, rate, target } from './tally';
import type { DecisionSummary, Grade, HandSummary, ProgressReport, StatLine } from './types';

const SEATS: readonly Position[] = ['UTG', '+1', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const STREETS: readonly Street[] = [0, 1, 2, 3];

/* ------------------------------------------------------------------ */
/* Statistics                                                          */
/* ------------------------------------------------------------------ */

interface Stat extends Pick<StatLine, 'key' | 'label' | 'help'> {
  /** Adds the chances that a hand gave. */
  readonly read: (hand: HandSummary, count: Count) => void;
  /** False for results that no strategy can be asked about. */
  readonly hasTarget?: boolean;
}

type Test = (d: DecisionSummary) => boolean;
type Share = (d: DecisionSummary) => number;

/** Something that a hand gives one chance to do before the flop, though it may take several decisions: the first yes settles it. */
function beforeTheFlop(count: Count, flag: boolean, { decisions }: HandSummary, did: Test, freq: Share): void {
  let isAsked = false;
  for (const d of decisions) {
    if (d.street > 0) continue;
    isAsked = true;
    count.expect(freq(d));
    if (did(d)) break;
  }
  if (isAsked) count.add(flag);
}

/** Nothing to pay: the big blind after limps. */
const isFree: Test = (d) => d.spot === 'vs-limp' && d.position === 'BB';

/** A flag of the hand against how often balanced play does the same in the decision where it was set. */
function flagged(count: Count, flag: boolean | null, { decisions }: HandSummary, isIt: Test, freq: Share): void {
  if (flag === null) return;
  const decision = decisions.find(isIt);
  if (!decision) return;
  count.add(flag);
  count.expect(freq(decision));
}

const folds: Share = (d) => d.gto.fold;
const raises: Share = (d) => d.gto.aggressive;

const STATS: readonly Stat[] = [
  {
    key: 'vpip',
    label: 'Hands played',
    help: 'How often you put money in before the flop by choice (VPIP).',
    read: (hand, count) =>
      beforeTheFlop(
        count,
        hand.flags.vpip,
        hand,
        (d) => d.did !== 'fold' && !(d.did === 'passive' && isFree(d)),
        (d) => d.gto.aggressive + (isFree(d) ? 0 : d.gto.passive),
      ),
  },
  {
    key: 'pfr',
    label: 'Raises before the flop',
    help: 'How often you raise or re-raise before the flop (PFR).',
    read: (hand, count) => beforeTheFlop(count, hand.flags.pfr, hand, (d) => d.did === 'aggressive', raises),
  },
  {
    key: 'threeBet',
    label: 'Re-raises',
    help: 'How often you raise again when one player has raised before the flop (3-bet).',
    read: (hand, count) =>
      flagged(count, hand.flags.threeBet, hand, (d) => d.street === 0 && (d.spot === 'vs-open' || d.spot === 'squeeze'), raises),
  },
  {
    key: 'foldToThreeBet',
    label: 'Folds to re-raises',
    help: 'How often you give up when your own raise is raised again.',
    read: (hand, count) => flagged(count, hand.flags.foldToThreeBet, hand, (d) => d.street === 0 && d.spot === 'vs-3bet', folds),
  },
  {
    key: 'cbet',
    label: 'Continuation bets',
    help: 'How often you bet the flop after you made the last raise before it.',
    read: (hand, count) => flagged(count, hand.flags.cbet, hand, (d) => d.street === 1, raises),
  },
  {
    key: 'foldToCbet',
    label: 'Folds to continuation bets',
    help: 'How often you give up on the flop when the raiser bets again.',
    read: (hand, count) => flagged(count, hand.flags.foldToCbet, hand, (d) => d.street === 1 && d.spot === 'vs-bet', folds),
  },
  {
    key: 'aggression',
    label: 'Bets and raises after the flop',
    help: 'Share of your decisions after the flop in which you bet or raise.',
    read: ({ decisions }, count) => {
      for (const d of decisions) {
        if (d.street === 0) continue;
        count.add(d.did === 'aggressive');
        count.expect(raises(d));
      }
    },
  },
  {
    key: 'wentToShowdown',
    label: 'Showdowns',
    help: 'How often you see the end of the hand once you have seen a flop.',
    hasTarget: false,
    read: ({ flags }, count) => {
      if (flags.sawFlop) count.add(flags.wentToShowdown);
    },
  },
  {
    key: 'wonShowdown',
    label: 'Showdowns won',
    help: 'How often you win when the cards are turned over.',
    hasTarget: false,
    read: ({ flags }, count) => {
      if (flags.wentToShowdown) count.add(flags.wonShowdown);
    },
  },
];

/** Seven statistics are read every time the page is opened, so chance has to be ruled out better than for a single count. */
const SIGMAS = 3;

/** A quarter of the target is a clear difference, but never less than 4 points, and 10 points always are. */
const clearGap = (balanced: number): number => Math.min(0.1, Math.max(0.04, balanced / 4));

function lineOf({ key, label, help, hasTarget = true }: Stat, t: Count): StatLine {
  const line = { key, label, help, you: t.chances > 0 ? rate(t) : null, chances: t.chances };
  if (!hasTarget || t.chances === 0) return { ...line, target: null, signal: 'unknown' };
  const balanced = target(t);
  if (t.chances < ENOUGH) return { ...line, target: balanced, signal: 'unknown' };
  const direction = deviation(t, clearGap(balanced), SIGMAS);
  return { ...line, target: balanced, signal: direction > 0 ? 'too-high' : direction < 0 ? 'too-low' : 'fine' };
}

/* ------------------------------------------------------------------ */
/* The report                                                          */
/* ------------------------------------------------------------------ */

export const isMeasured = ({ practice, reviewed }: HandSummary): boolean => reviewed && !practice;

/** All hands that say something about the play, added up in one go. */
export function progress(summaries: readonly HandSummary[]): ProgressReport {
  const hands = summaries.filter(isMeasured);
  const sum = { net: 0, expectedNet: 0, won: 0, expectedWon: 0, lost: 0 };
  const byGrade: Record<Grade, number> = { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
  const byStreet = STREETS.map((street) => ({ street, decisions: 0, lossBb: 0 }));
  const seats = new Map(SEATS.map((position) => [position, { position, hands: 0, net: 0, lossBb: 0 }]));
  const counts = STATS.map(() => new Count());

  for (const hand of hands) {
    sum.net += hand.net;
    sum.expectedNet += hand.expectedNet;
    sum.won += hand.net / hand.bb;
    sum.expectedWon += hand.expectedNet / hand.bb;
    sum.lost += hand.lossBb;
    const seat = seats.get(hand.position);
    if (seat) {
      seat.hands += 1;
      seat.net += hand.net;
      seat.lossBb += hand.lossBb;
    }
    for (const d of hand.decisions) {
      const street = byStreet[d.street];
      street.lossBb += d.lossBb;
      if (d.trivial) continue;
      street.decisions += 1;
      byGrade[d.grade] += 1;
    }
    STATS.forEach((stat, i) => stat.read(hand, counts[i]));
  }

  const perHundred = (amount: number): number => (hands.length > 0 ? (100 * amount) / hands.length : 0);
  return {
    hands: hands.length,
    net: sum.net,
    expectedNet: sum.expectedNet,
    winRate: perHundred(sum.won),
    expectedWinRate: perHundred(sum.expectedWon),
    lossPer100: perHundred(sum.lost),
    decisions: byStreet.reduce((all, { decisions }) => all + decisions, 0),
    goodDecisions: byGrade.best + byGrade.good,
    byGrade,
    byStreet,
    byPosition: [...seats.values()].filter((seat) => seat.hands > 0),
    stats: STATS.map((stat, i) => lineOf(stat, counts[i])),
    leaks: findLeaks(hands),
  };
}
