/** The best move and the second best one, as somebody can use them who has played for a day, and how far behind is what is not the best. */
import type { DecisionFacts } from '@/brain/types';
import { optionClass, withSoundCalls } from '@/coach/facts';
import { isDoubtfulRead } from '@/coach/goodRead';
import { isAsGood, verdict as judge } from '@/coach/grade';
import { asTheyPlay } from '@/coach/reads';
import type { Level, ReviewedDecision, Verdict } from '@/coach/types';
import { costOf, toTenths } from '@/coach/words';
import { formatAmount } from '@/poker/format';
import type { AmountUnits } from '@/poker/format';
import type { Cents } from '@/poker/types';
import { byWorth, playsOf } from './plays';
import type { Judged, Play } from './plays';
import { averageStyle, formatAverageWithUnit } from './words';

/** From the smallest gap to the largest. */
export const GAP_WORDS = ['just as good', 'almost as good', 'a little worse', 'probably worse', 'worse', 'much worse'] as const;
type GapWord = (typeof GAP_WORDS)[number];

/** How far a move is behind the best one. */
export interface Gap {
  readonly word: GapWord;
  /** In tenths of a big blind. 0 where that is nothing. */
  readonly cost: Cents;
  /** The numbers are too rough to say more. */
  readonly atLeast: boolean;
}

export interface Move {
  readonly label: 'Best move' | 'Second best' | 'You';
  /** "Call", "Raise to 24", and in one move all sizes that are worth the same: "Bet 8 or 12". */
  readonly name: string;
  /** All plays that it stands for, the smallest first. */
  readonly plays: readonly Play[];
  /** What the player did. */
  readonly mine: boolean;
  /** Null for the best move. */
  readonly gap: Gap | null;
}

/**
 * The numbers that the words about a decision rest on: after a good read those of
 * the players who were really there. Null where nothing was to decide, and where
 * nobody knows them.
 */
function basisOf(decision: ReviewedDecision, level: Level): Judged | null {
  const { facts, verdict } = decision;
  if (facts.tier === 'none') return null;
  if (!verdict.read) return { facts: { ...withSoundCalls(facts), reads: null }, verdict };
  const real = asTheyPlay(facts);
  if (!real) return null;
  const theirs = { ...real, reads: null };
  return { facts: theirs, verdict: { best: isDoubtfulRead(decision) ? judge(theirs, level).best : facts.chosen } };
}

/** In big blinds: from here on no gap is small, and from there on every one that is certain is large. */
const NOT_SMALL = 2;
const LARGE = 10;

/**
 * The word for a gap. The grade alone would play down a large one: it is milder where the numbers are rough.
 * `shown` is the gap in the table of all plays, `cost` the part of it that counts as an error.
 */
function wordFor({ grade, free }: Pick<Verdict, 'grade' | 'free'>, shown: Cents, cost: Cents, bb: Cents): GapWord {
  const isSmall = shown < NOT_SMALL * bb;
  if (free) return shown === 0 ? 'just as good' : isSmall ? 'almost as good' : 'probably worse';
  if (grade === 'blunder' || cost >= LARGE * bb) return 'much worse';
  return grade === 'inaccuracy' && isSmall ? 'a little worse' : 'worse';
}

function gapOf({ index, behind, mine }: Play, { facts }: Judged, decision: ReviewedDecision, level: Level): Gap {
  const verdict = mine ? decision.verdict : judge({ ...facts, chosen: index }, level);
  const { free, unsure = false, lossBb } = verdict;
  const shown = behind === 'same' ? 0 : Math.max(0, toTenths(behind, facts.bb));
  const cost = !free && (mine || unsure) ? costOf(lossBb, facts.bb) : shown;
  return { word: wordFor(verdict, shown, cost, facts.bb), cost, atLeast: unsure };
}

/** Never more than the gap of a play that is worth less. What the player is charged for that one can be only a part of it. */
function within(gap: Gap, limit: Gap): Gap {
  const word = GAP_WORDS[Math.min(...[gap, limit].map((g) => GAP_WORDS.indexOf(g.word)))];
  return gap.cost > limit.cost ? { word, cost: limit.cost, atLeast: limit.cost > 0 } : { ...gap, word };
}

const oneOf = (items: readonly string[]): string => (items.length < 2 ? items.join() : `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`);

/** `plays` are one, or several sizes of the same kind from the smallest to the largest. */
function nameOf(plays: readonly Play[], { options }: DecisionFacts, units: AmountUnits): string {
  const [{ index, label, short }] = plays;
  const { kind } = options[index].action;
  if (kind === 'call') return 'Call';
  if (plays.length === 1) return short === 'All-in' ? short : label;
  const sizes = plays.map((play) => options[play.index].action.to);
  const [low, high] = [sizes[0], sizes[sizes.length - 1]];
  const amounts = [...new Set(sizes.map((to) => formatAmount(to, units)))];
  if (kind === 'raise') return `Raise to ${oneOf(amounts)}`;
  const isUnbroken = options.every(({ action: { to }, allIn }) => allIn || to < low || to > high || sizes.includes(to));
  return `Bet ${amounts.length > 2 && isUnbroken ? `${amounts[0]} to ${amounts[amounts.length - 1]}` : oneOf(amounts)}`;
}

/**
 * The best move, the second best one, and what the player did if that was neither.
 * They follow each other as in the table of all plays, except that sizes nobody can
 * tell apart are one move.
 */
export function movesOf(decision: ReviewedDecision, level: Level, units: AmountUnits): readonly Move[] {
  const basis = basisOf(decision, level);
  if (!basis) return [];
  const { facts } = basis;
  const gaps = new Map<Play, Gap>();
  const gap = (play: Play): Gap => {
    const known = gaps.get(play) ?? gapOf(play, basis, decision, level);
    gaps.set(play, known);
    return known;
  };
  const isSize = ({ index }: Play): boolean => optionClass(facts.options[index]) === 'aggressive' && !facts.options[index].allIn;
  const isSameMove = (a: Play, b: Play): boolean =>
    a === b || (isSize(a) && isSize(b) && gap(a).word === gap(b).word && isAsGood(facts, facts.options[a.index], facts.options[b.index]));
  const move = (label: Move['label'], plays: readonly Play[], howFar: Gap | null): Move => {
    const sorted = [...plays].sort((a, b) => facts.options[a.index].action.to - facts.options[b.index].action.to);
    return { label, name: nameOf(sorted, facts, units), plays: sorted, mine: plays.some((p) => p.mine), gap: howFar };
  };

  const all = byWorth(playsOf(basis, units));
  // Whoever folds although checking is free gives up for nothing. Nobody would advise that.
  const ranked = all.filter(({ quiet }) => !quiet || facts.toCall > 0);
  const first = ranked.filter((play) => isSameMove(play, ranked[0]));
  const rest = ranked.filter((play) => !first.includes(play));
  const next = rest.filter((play) => isSameMove(play, rest[0]));
  const mine = all.find((play) => play.mine && !first.includes(play) && !next.includes(play));
  const isNextWorthMore = !mine || (next.length > 0 && next[0].ev >= mine.ev);

  const moves: Move[] = [];
  if (first.length > 0) moves.push(move('Best move', first, null));
  if (next.length > 0 && isNextWorthMore) {
    const own = next.find((play) => play.mine);
    moves.push(move('Second best', next, own ? gap(own) : mine ? within(gap(next[0]), gap(mine)) : gap(next[0])));
  }
  if (mine) moves.push(move('You', [mine], gap(mine)));
  return moves;
}

/** Does the row of what the player did tell what that has cost, so that nothing else has to? */
export const tellsCost = (moves: readonly Move[], level: Level): boolean => level !== 'beginner' && moves.some(({ mine, gap }) => mine && gap !== null && gap.cost > 0);

/** How far every move is behind: "a little worse" for beginners, "−0.8 bb" for the others. */
export function gapTexts(moves: readonly Move[], level: Level, units: AmountUnits): readonly (string | null)[] {
  const style = averageStyle(moves.map(({ gap }) => gap?.cost ?? 0), units);
  return moves.map(({ gap }) => {
    if (!gap) return null;
    if (level === 'beginner') return gap.word;
    if (gap.cost === 0) return gap.word === 'just as good' ? 'same' : gap.word;
    return `${gap.atLeast ? 'at least ' : ''}${formatAverageWithUnit(-gap.cost, units, style)}`;
  });
}

function spokenGap({ word, cost, atLeast }: Gap, level: Level, units: AmountUnits): string {
  if (level === 'beginner' || cost === 0) return word;
  const amount = formatAverageWithUnit(cost, units).replace(/ bb$/, cost === units.bb ? ' big blind' : ' big blinds');
  return `${atLeast ? 'at least ' : ''}${amount} behind`;
}

/** The same for screen readers: "Best move: call. Second best: fold, 0.8 big blinds behind." */
export const spokenMoves = (moves: readonly Move[], level: Level, units: AmountUnits): string =>
  moves
    .map(({ label, name, mine, gap }) => {
      const parts = [name.charAt(0).toLowerCase() + name.slice(1), mine && label !== 'You' && 'your play', gap && spokenGap(gap, level, units)];
      return `${label}: ${parts.filter(Boolean).join(', ')}.`;
    })
    .join(' ');
