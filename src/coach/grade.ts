/**
 * The grader. What a decision cost sets the grade; how often balanced play does
 * it can only excuse it. Everything is measured in big blinds.
 */
import type { DecisionFacts, OptionFacts, Tier } from '@/brain/types';
import { classOf } from '@/poker/cards';
import { handShares, highestEv, isInRange, LIVE, ofClass, optionClass, played, withSoundCalls, trust } from './facts';
import { quietEv } from './price';
import type { ActionClass, Grade, Level, Verdict } from './types';

/** From here on an action is a regular part of the mix. It costs nothing, unless the gap is too large to be solver error. */
export const IN_MIX = 0.1;
/** An action this frequent, or this close to the most frequent one, is "best". */
const TOP = 0.4;
const TOP_MARGIN = 0.05;
/** Losses are judged against the pot, but never against less than this. */
const POT_FLOOR = 12;
/** Allowance for solver error: 2.33 standard errors give about 1% false alarms. */
const NOISE_FACTOR = 2.33;
/** A gap of more than this share of the pot is real, however rough the numbers are. */
const MOST_NOISE = 0.08;
/** Share of an option that counts as "always". */
const PURE = 0.97;

/** Loss as a share of the pot up to which a decision is an inaccuracy, then a mistake. */
const LIMITS: Readonly<Record<Level, { readonly inaccuracy: number; readonly mistake: number }>> = {
  beginner: { inaccuracy: 0.05, mistake: 0.1 },
  standard: { inaccuracy: 0.025, mistake: 0.08 },
  expert: { inaccuracy: 0.025, mistake: 0.075 },
};

/** The largest gap in big blinds that solver error can explain. In a small pot that is at least `least`. */
const mostNoise = (potBb: number, least: number): number => Math.max(least, MOST_NOISE * potBb);

/** Differences up to this many big blinds are too small to mean anything. */
export function tolerance(potBb: number, gapNoiseBb: number, tier: Tier): number {
  const base = Math.max(0.05, 0.01 * potBb, NOISE_FACTOR * gapNoiseBb);
  const rough = tier === 'solver' ? base : Math.max(2 * base, tier === 'estimate' ? 0.05 * potBb : 0);
  return Math.min(rough, mostNoise(potBb, 0.5));
}

/** The tolerance between two options of one decision, in big blinds. */
export function gapTolerance(facts: DecisionFacts, a: OptionFacts, b: OptionFacts): number {
  return tolerance(facts.pot / facts.bb, Math.hypot(a.noise, b.noise) / facts.bb, trust(facts));
}

/** A cell of the 13x13 chart together with the cells that touch it. */
function neighbourhood(cell: number): number[] {
  const row = Math.floor(cell / 13);
  const column = cell % 13;
  const cells: number[] = [];
  for (let r = Math.max(0, row - 1); r <= Math.min(12, row + 1); r++) {
    for (let c = Math.max(0, column - 1); c <= Math.min(12, column + 1); c++) cells.push(r * 13 + c);
  }
  return cells;
}

/**
 * An obvious spot. Before the flop: the hand and all its neighbours on the chart
 * always do the same. After it: one option is always chosen and is worth at
 * least a tenth of the pot more than any other.
 */
function isObvious(facts: DecisionFacts): boolean {
  const { options, strategyGrid } = facts;
  if (facts.tier === 'none' || options.length < 2) return true;
  if (facts.street > 0) {
    const top = options.find((o) => o.freq >= PURE);
    return top !== undefined && options.every((o) => o === top || top.ev - o.ev >= 0.1 * facts.pot);
  }
  const shares = handShares(options);
  const always = (Object.keys(shares) as ActionClass[]).find((cls) => shares[cls] >= PURE);
  if (always === undefined) return false;
  return neighbourhood(classOf(facts.hole[0], facts.hole[1])).every((cell) => {
    let all = 0;
    let same = 0;
    options.forEach((o, i) => {
      const share = strategyGrid[i]?.[cell] ?? 0;
      all += share;
      if (optionClass(o) === always) same += share;
    });
    // Hands that never get here say nothing about how obvious the spot is.
    return all < 0.5 || same / all >= PURE;
  });
}

export interface Cost {
  /** Big blinds that count as given up. */
  readonly loss: number;
  /** Balanced play does this now and then, so it is an inaccuracy at worst. */
  readonly excused: boolean;
}

/** A loss as a share of the pot it was made in, both in big blinds. */
export const lossShare = (loss: number, potBb: number): number => loss / Math.max(potBb, POT_FLOOR);

/** The word for a decision that did cost something. */
export function severity({ loss, excused }: Cost, potBb: number, tier: Tier, level: Level): Grade {
  const limits = LIMITS[level];
  const share = lossShare(loss, potBb);
  if (excused) return 'inaccuracy';
  // A small share of a huge pot can still be a lot of money.
  if (share <= limits.inaccuracy) return loss >= 5 ? 'mistake' : 'inaccuracy';
  if ((share <= limits.mistake || loss < 1) && loss < 10) return 'mistake';
  // Values in multiway and estimated spots are too rough for the harshest word, unless a lot of money is gone.
  return tier !== 'solver' && share <= 0.15 && loss < 10 ? 'mistake' : 'blunder';
}

/**
 * The play to recommend: the most valuable one balanced play uses, and of several
 * that look the same in a table of options the most frequent. Between options it
 * mixes, a tiny lead is only what is left of the solver's error.
 */
function recommended({ options, bb }: DecisionFacts): OptionFacts | undefined {
  const top = highestEv(played(options));
  if (!top) return undefined;
  return played(options).reduce((best, o) => (top.ev - o.ev < 0.05 * bb && o.freq > best.freq ? o : best), top);
}

const isTop = (share: number, others: readonly number[]): boolean =>
  share >= TOP || share >= Math.max(...others) - TOP_MARGIN;

export function verdict(raw: DecisionFacts, level: Level): Verdict {
  const facts = withSoundCalls(raw);
  const { options, bb } = facts;
  const potBb = facts.pot / bb;
  const bestOption = recommended(facts);
  const best = bestOption ? options.indexOf(bestOption) : -1;
  const me = options[facts.chosen];
  const obvious = isObvious(facts);

  if (!me || !bestOption) {
    return { grade: 'best', loss: 0, lossBb: 0, free: true, edge: false, sizeOnly: false, best, trivial: obvious };
  }

  if (me.action.kind === 'fold' && facts.toCall === 0) {
    const given = Math.max(0, bestOption.ev - me.ev);
    return {
      grade: 'blunder',
      loss: Math.round(given),
      lossBb: given / bb,
      free: false,
      edge: false,
      sizeOnly: false,
      best,
      trivial: false,
    };
  }

  if (facts.tier === 'none') {
    return { grade: 'best', loss: 0, lossBb: 0, free: true, edge: false, sizeOnly: false, best, trivial: true };
  }

  // First the kind of action, then its size among actions of the same kind.
  const shares = handShares(options);
  const cls = optionClass(me);
  const classShare = shares[cls];
  const peers = ofClass(options, cls);
  // What the kind of action is worth: with its usual size, or with the hero's own if that is worth more.
  const usual = Math.min(bestOption.ev, (highestEv(played(peers)) ?? me).ev);
  const classEv = classShare >= LIVE ? Math.max(me.ev, usual) : me.ev;

  // Each step has its own tolerance: the noise of a check says nothing about two bet sizes.
  const against = (rivals: readonly OptionFacts[]): number =>
    gapTolerance(facts, highestEv(rivals.filter((o) => o !== me)) ?? me, me);
  const tol = against(played(options));
  const sizeTol = classShare >= LIVE ? against(played(peers)) : tol;

  const classGap = Math.max(0, bestOption.ev - classEv) / bb;
  const sizeGap = Math.max(0, classEv - me.ev) / bb;
  const sizeShare = classShare > 0 ? me.freq / classShare : 0;
  // Frequencies of a hand that balanced play never brings here only excuse small gaps.
  const isKnownMix = isInRange(facts);
  const mixExcuses = (gap: number, limit: number): boolean => isKnownMix || gap <= 3 * limit;
  // What balanced play does often has more to say for it than a play it never makes.
  const mixIsFree = (gap: number, limit: number): boolean => gap <= mostNoise(potBb, 1) && mixExcuses(gap, limit);
  const classFine = classGap <= tol || (classShare >= IN_MIX && mixIsFree(classGap, tol));
  const sizeFine = sizeGap <= sizeTol || (me.freq >= LIVE && sizeShare >= IN_MIX && mixIsFree(sizeGap, sizeTol));

  const lossBb = (classFine ? 0 : classGap) + (sizeFine ? 0 : sizeGap);
  const free = classFine && sizeFine;
  let grade: Grade;
  if (free) {
    const top =
      isTop(classShare, Object.values(shares)) &&
      isTop(
        sizeShare,
        peers.map((o) => (classShare > 0 ? o.freq / classShare : 0)),
      );
    grade = top ? 'best' : 'good';
  } else {
    const excused =
      mixExcuses(lossBb, Math.max(tol, sizeTol)) &&
      (classFine || classShare >= LIVE) &&
      (sizeFine || me.freq >= LIVE);
    grade = severity({ loss: lossBb, excused }, potBb, facts.tier, level);
    // What a raise would have won in an estimated spot rests on a guess about who folds.
    // The harshest word is for what the price alone, or a play without a raise, can prove.
    if (grade === 'blunder' && facts.tier === 'estimate') {
      const certain = Math.max(0, quietEv(facts) - me.ev) / bb;
      if (severity({ loss: certain, excused }, potBb, facts.tier, level) !== 'blunder') grade = 'mistake';
    }
  }

  return {
    grade,
    loss: Math.round(lossBb * bb),
    lossBb,
    free,
    edge: grade === 'good' && me.freq < LIVE,
    sizeOnly: classFine && !sizeFine,
    best,
    // An obvious spot that was played wrong is an error like any other.
    trivial: obvious && free,
  };
}
