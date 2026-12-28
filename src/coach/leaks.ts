/**
 * Leaks: kinds of decisions in which something is done clearly too often or too
 * rarely. A small deviation has to cost money as well, or players who only mix a
 * little differently would be accused; losses alone would accuse bad luck with
 * one expensive hand. A large and certain one is a leak even if every single
 * decision was free: balanced play does not mind, but opponents who notice do.
 */
import type { SpotKind } from '@/brain/types';
import { POOLS, type Pool, type Words } from './leakPools';
import { Count, deviation, rate, target } from './tally';
import type { DecisionSummary, HandSummary, Leak } from './types';
import { percent } from './words';

/** At least this far from balanced play, in shares of all chances. */
const MIN_GAP = 0.1;
/** Big blinds per 100 hands. What costs less has to be certain from the numbers alone. */
const MIN_COST = 0.1;
/** Decisions that cost something. Three or four in one direction happen to balanced players too. */
const MIN_ERRORS = 5;
/** Standard deviations that make a habit certain, whatever it costs. */
const CERTAIN = 4;
const MAX_LEAKS = 3;

/** 1 for something done too often, -1 for too rarely. */
type Direction = 1 | -1;

/** The end of the id of a leak that costs next to nothing so far. Other decisions show it than one that costs money. */
const FREE = '-free';

export const isFreeLeak = (id: string): boolean => id.endsWith(FREE);

/* ------------------------------------------------------------------ */
/* Which decisions belong to a leak                                    */
/* ------------------------------------------------------------------ */

/** Done in the direction of the leak, whether it cost something or not. */
const follows = (pool: Pool, direction: Direction, d: DecisionSummary): boolean => pool.did(d) === direction > 0;

/** How far a decision that follows a leak is from what balanced play does with this hand, 0..1. */
const strays = ({ freq }: Pool, direction: Direction, d: DecisionSummary): number => (direction > 0 ? 1 - freq(d) : freq(d));

/** How clearly a decision shows a leak. 0 if it does not. */
type Shows = (d: DecisionSummary, hand: HandSummary) => number;

/**
 * For every leak the decisions that show it, by its id. One that costs money is
 * shown by the errors, the more expensive the better. Where the habit is free, no
 * single decision was wrong, and those far from balanced play show it best. As a
 * leak is at least ten points away from it, one of its decisions is, too.
 */
export const SHOWS: ReadonlyMap<string, Shows> = new Map(
  POOLS.flatMap((pool) =>
    ([[1, pool.tooOften], [-1, pool.tooRarely]] as const).flatMap(([direction, words = []]) => {
      const belongs = (d: DecisionSummary, hand: HandSummary): boolean =>
        pool.spots.includes(d.spot) && pool.has(d, hand) && follows(pool, direction, d);
      const costly: Shows = (d, hand) => (d.lossBb > 0 && belongs(d, hand) ? d.lossBb : 0);
      const free: Shows = (d, hand) => (belongs(d, hand) && strays(pool, direction, d) >= MIN_GAP ? strays(pool, direction, d) : 0);
      return words.flatMap(({ id }) => [[id, costly], [id + FREE, free]] as const);
    }),
  ),
);

/* ------------------------------------------------------------------ */
/* The search                                                          */
/* ------------------------------------------------------------------ */

interface Finding {
  readonly pool: Pool;
  readonly direction: Direction;
  readonly you: number;
  readonly target: number;
  /** All decisions of this kind. */
  readonly chances: readonly DecisionSummary[];
  /** Most of them came up between two players. */
  readonly isHeadsUp: boolean;
}

interface Bin {
  readonly pool: Pool;
  readonly chances: DecisionSummary[];
  headsUp: number;
}

/** The decisions of each kind. Every hand is looked at once, and only for what its spots allow: with thousands of hands it matters. */
function sortOut(hands: readonly HandSummary[]): readonly Bin[] {
  const bins = POOLS.map((pool): Bin => ({ pool, chances: [], headsUp: 0 }));
  const at = new Map<SpotKind, Bin[]>();
  for (const bin of bins) for (const spot of bin.pool.spots) at.set(spot, [...(at.get(spot) ?? []), bin]);
  for (const hand of hands) {
    for (const d of hand.decisions) {
      for (const bin of at.get(d.spot) ?? []) {
        if (!bin.pool.has(d, hand)) continue;
        bin.chances.push(d);
        if (hand.players === 2) bin.headsUp++;
      }
    }
  }
  return bins;
}

function countOf(pool: Pool, chances: readonly DecisionSummary[]): Count {
  const count = new Count();
  for (const d of chances) {
    count.add(pool.did(d));
    count.expect(pool.freq(d));
  }
  return count;
}

/** The kinds of decisions that stand out. */
const examine = (hands: readonly HandSummary[]): readonly Finding[] =>
  sortOut(hands).flatMap(({ pool, chances, headsUp }) => {
    const count = countOf(pool, chances);
    const direction = deviation(count, MIN_GAP);
    if (direction === 0 || !(direction > 0 ? pool.tooOften : pool.tooRarely)) return [];
    return [{ pool, direction, you: rate(count), target: target(count), chances, isHeadsUp: headsUp > chances.length / 2 }];
  });

interface Proof {
  readonly finding: Finding;
  /** Decisions that went wrong in this direction and cost something. */
  readonly wrong: readonly DecisionSummary[];
  readonly perHundred: number;
}

const cost = (decisions: readonly DecisionSummary[]): number => decisions.reduce((sum, d) => sum + d.lossBb, 0);

const isCertain = ({ pool, direction }: Finding, chances: readonly DecisionSummary[]): boolean =>
  pool.norm !== null && deviation(countOf(pool, chances), MIN_GAP, CERTAIN) === direction;

/** What a finding proves without the decisions that bigger leaks have explained. Null when that is too little. */
function prove(finding: Finding, explained: ReadonlySet<DecisionSummary>, hands: number): Proof | null {
  const chances = finding.chances.filter((d) => !explained.has(d));
  const wrong = chances.filter((d) => d.lossBb > 0 && follows(finding.pool, finding.direction, d));
  const perHundred = (100 * cost(wrong)) / hands;
  const isCostly = wrong.length >= MIN_ERRORS && perHundred >= MIN_COST;
  return isCostly || isCertain(finding, chances) ? { finding, wrong, perHundred } : null;
}

/** One guilty part of a family is named, otherwise the family as a whole is. */
function withoutRepeats(found: readonly Finding[]): readonly Finding[] {
  return found.filter(({ pool, direction }) => {
    if (!pool.family) return true;
    const family = found.filter((f) => f.pool.family === pool.family && f.direction === direction);
    const parts = family.filter((f) => !f.pool.isWhole).length;
    return pool.isWhole ? parts !== 1 : parts === 1 || parts === family.length;
  });
}

const severity = (perHundred: number): Leak['severity'] => (perHundred >= 3 ? 3 : perHundred >= 1 ? 2 : 1);

function detail({ pool, you, target: balanced }: Finding, isFree: boolean): string {
  const habit = pool.habit(percent(you));
  if (!pool.norm) return `${habit}.`;
  return isFree
    ? `${habit}, balanced play ${percent(balanced)} with the same cards. Opponents who notice the habit can use it against you.`
    : `${habit}. ${pool.norm(percent(balanced))}.`;
}

/** These reasons explain at least half of what the wrong decisions cost. */
const accountFor = (reasons: ReadonlySet<string>, wrong: readonly DecisionSummary[]): boolean =>
  wrong.length > 0 && cost(wrong.filter((d) => reasons.has(d.templateId))) >= cost(wrong) / 2;

const wordsFor = (causes: readonly Words[], wrong: readonly DecisionSummary[]): Words | undefined =>
  causes.find(({ reasons }) => !reasons || accountFor(reasons, wrong));

function describe({ finding, wrong, perHundred }: Proof): Leak | null {
  const { pool, direction, you, target: balanced, chances, isHeadsUp } = finding;
  const words = wordsFor((direction > 0 ? pool.tooOften : pool.tooRarely) ?? [], wrong);
  if (!words) return null;
  const isFree = perHundred < MIN_COST;
  return {
    id: isFree ? words.id + FREE : words.id,
    title: words.title,
    detail: detail(finding, isFree),
    tip: (isHeadsUp && words.headsUp) || words.tip,
    chances: chances.length,
    you,
    target: balanced,
    cost: perHundred,
    severity: severity(perHundred),
  };
}

/** The most expensive leaks first. A decision that one leak explains does not count for the next one. */
export function findLeaks(hands: readonly HandSummary[]): readonly Leak[] {
  const explained = new Set<DecisionSummary>();
  const proven = (findings: readonly Finding[]): readonly Proof[] =>
    findings.map((finding) => prove(finding, explained, hands.length)).filter((proof) => proof !== null);
  let open = withoutRepeats(proven(examine(hands)).map(({ finding }) => finding));
  const leaks: Leak[] = [];
  while (leaks.length < MAX_LEAKS) {
    const [top] = [...proven(open)].sort((a, b) => b.perHundred - a.perHundred);
    if (!top) break;
    const leak = describe(top);
    if (leak) leaks.push(leak);
    const { pool, direction, chances } = top.finding;
    for (const d of chances) if (follows(pool, direction, d)) explained.add(d);
    open = open.filter((finding) => finding !== top.finding);
  }
  return leaks;
}
