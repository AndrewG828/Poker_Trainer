/** Everything on the page that is worked out from the hands. */
import { isMeasured, progress } from '@/coach/progress';
import type { HandSummary, ProgressReport } from '@/coach/types';
import { winRateOf } from './money';
import type { WinRate } from './money';
import { changeOf, costliestGrade, curveOf, foldingPer100 } from './play';
import type { Change, Costliest, Curve } from './play';
import { counting, latest, withOwnMoney } from './range';
import type { Range } from './range';

export interface Study {
  readonly range: Range;
  /** Oldest first, without practice hands. */
  readonly hands: readonly HandSummary[];
  readonly reviewed: readonly HandSummary[];
  /** Those that count for the money, whether they are reviewed or not. */
  readonly own: readonly HandSummary[];
  /** How many there are when everything is shown. */
  readonly total: number;
  readonly report: ProgressReport;
  readonly change: Change | null;
  readonly curve: Curve | null;
  /** What folding everything would give up per 100 hands. */
  readonly folding: number;
  readonly costliest: Costliest | null;
  readonly winRate: WinRate | null;
}

function study(summaries: readonly HandSummary[], range: Range): Study {
  const all = counting(summaries);
  const hands = latest(summaries, range);
  const reviewed = hands.filter(isMeasured);
  const allReviewed = all.filter(isMeasured);
  const own = withOwnMoney(hands);
  return {
    range,
    hands,
    reviewed,
    own,
    total: all.length,
    report: progress(hands),
    change: changeOf(allReviewed, reviewed.length),
    curve: curveOf(allReviewed, reviewed.length),
    folding: foldingPer100(reviewed),
    costliest: costliestGrade(reviewed),
    winRate: winRateOf(own),
  };
}

const kept = new WeakMap<readonly HandSummary[], Map<Range, Study>>();

/** Adding up some ten thousand hands takes a moment, so each answer is kept until a hand is added. */
export function studyOf(summaries: readonly HandSummary[], range: Range): Study {
  const known = kept.get(summaries) ?? new Map<Range, Study>();
  kept.set(summaries, known);
  const found = known.get(range) ?? study(summaries, range);
  known.set(range, found);
  return found;
}
