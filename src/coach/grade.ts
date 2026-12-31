/**
 * The grader. What a decision cost sets the grade; how often balanced play does
 * it can only excuse it. Everything is measured in big blinds.
 */
import type { DecisionFacts, OptionFacts, Tier } from '@/brain/types';
import { classOf } from '@/poker/cards';
import { gapError } from './doubt';
import { handShares, highestEv, isInRange, LIVE, ofClass, optionClass, played, withSoundCalls, trust } from './facts';
import { quietEv } from './price';
import { asTheyPlay } from './reads';
import type { ActionClass, Grade, Level, Verdict } from './types';
import { lossIn, toTenths } from './words';

/** From here on an action is a regular part of the mix. It costs nothing, unless the gap is too large to be solver error. */
export const IN_MIX = 0.1;
/** An action this frequent, or this close to the most frequent one, is "best". */
const TOP = 0.4;
const TOP_MARGIN = 0.05;
/** Losses are judged against the pot, but never against less than this. */
const POT_FLOOR = 12;
/** Allowance for solver error: 2.33 standard errors give about 1% false alarms. */
const NOISE_FACTOR = 2.33;
const MOST_NOISE = 0.08;
export const CLEARLY_AHEAD_BB = 0.05;
const CLOSE_BB = 0.2;
/** Share of an option that counts as "always". */
const PURE = 0.97;
/** In big blinds: the smallest amount a text can print. Advice has to be worth that much. */
const LEAST_GAIN = 0.1;

const LEAST_LOSS_BB = 0.05;
const EXPENSIVE_BB = 5;
const ERRORS_BEYOND_CHANCE = 1.5;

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

export function balancedTolerance(facts: DecisionFacts, a: OptionFacts, b: OptionFacts): number {
  const usual = gapTolerance(facts, a, b);
  return facts.street === 0 ? usual : Math.max(usual, gapError(facts, a, b) / facts.bb + LEAST_LOSS_BB);
}

function mayBeEqual(facts: DecisionFacts, o: OptionFacts, best: OptionFacts): boolean {
  const gap = (best.ev - o.ev) / facts.bb;
  return Math.abs(gap) <= balancedTolerance(facts, o, best) && (o.freq >= IN_MIX || gap <= CLOSE_BB);
}

export function isAsGood(facts: DecisionFacts, o: OptionFacts, best: OptionFacts): boolean {
  const shown = ({ ev }: OptionFacts): number => toTenths(ev, facts.bb);
  const isSurelyWorse = (other: OptionFacts): boolean => other.ev < best.ev && !mayBeEqual(facts, other, best);
  return o === best || (mayBeEqual(facts, o, best) && !facts.options.some((other) => isSurelyWorse(other) && shown(other) >= shown(o)));
}

export function looksWorse(raw: DecisionFacts, { edge, best }: Verdict): boolean {
  const facts = withSoundCalls(raw);
  const [me, top] = [facts.options[facts.chosen], facts.options[best]];
  return edge && top.ev - me.ev >= LEAST_LOSS_BB * facts.bb && !isAsGood(facts, me, top);
}

export function certainGap(facts: DecisionFacts, a: OptionFacts, b: OptionFacts): number {
  return balancedTolerance(facts, a, b) + (ERRORS_BEYOND_CHANCE * gapError(facts, a, b)) / facts.bb;
}

interface Charge {
  readonly loss: number;
  readonly certain: number;
}

function charge(facts: DecisionFacts, a: OptionFacts, b: OptionFacts, gap: number, loss = gap): Charge {
  if (gap > certainGap(facts, a, b)) return { loss, certain: gap };
  return { loss: Math.max(0, gap - gapError(facts, a, b) / facts.bb), certain: 0 };
}

function surelyAhead(facts: DecisionFacts, rivals: readonly OptionFacts[], me: OptionFacts): OptionFacts {
  const atLeast = (o: OptionFacts): number => o.ev - gapError(facts, o, me);
  return rivals.filter((o) => o !== me).reduce((top, o) => (top === me || atLeast(o) > atLeast(top) ? o : top), me);
}

/**
 * The gap between two options is no error of the numbers, however large that is.
 * The tolerance has an upper limit, so that rough numbers do not hide a real
 * mistake. Advice that goes beyond balanced play must not rest on them.
 */
export const isBeyondNoise = (a: OptionFacts, b: OptionFacts): boolean =>
  Math.abs(a.ev - b.ev) > NOISE_FACTOR * Math.hypot(a.noise, b.noise);

/** The first play earns enough more than the second to advise it. */
export function isClearlyBetter(facts: DecisionFacts, a: OptionFacts, b: OptionFacts): boolean {
  const gain = (a.ev - b.ev) / facts.bb;
  return gain >= LEAST_GAIN && gain > gapTolerance(facts, a, b) && isBeyondNoise(a, b);
}

export function clearlyAhead(facts: DecisionFacts, me: OptionFacts): OptionFacts | null {
  const top = highestEv(facts.options);
  return top && (top.ev - me.ev) / facts.bb > gapTolerance(facts, top, me) ? top : null;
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
  if (share <= limits.inaccuracy) return loss >= EXPENSIVE_BB ? 'mistake' : 'inaccuracy';
  if ((share <= limits.mistake || loss < 1) && loss < 10) return 'mistake';
  // Values in multiway and estimated spots are too rough for the harshest word, unless a lot of money is gone.
  return tier !== 'solver' && share <= 0.15 && loss < 10 ? 'mistake' : 'blunder';
}

const oneStepMilder = (grade: Grade): Grade => (grade === 'blunder' ? 'mistake' : 'inaccuracy');

/**
 * The play to recommend: the most valuable one balanced play uses, and of several
 * that look the same in a table of options the most frequent. Between options it
 * mixes, a tiny lead is only what is left of the solver's error.
 */
function recommended({ options, bb }: DecisionFacts): OptionFacts | undefined {
  const top = highestEv(played(options));
  if (!top) return undefined;
  return played(options).reduce((best, o) => (top.ev - o.ev < CLEARLY_AHEAD_BB * bb && o.freq > best.freq ? o : best), top);
}

const isTop = (share: number, others: readonly number[]): boolean =>
  share >= TOP || share >= Math.max(...others) - TOP_MARGIN;

/** The decision by the rules of balanced play. */
function balancedVerdict(raw: DecisionFacts, level: Level): Verdict {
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
    const lossBb = Math.max(0, bestOption.ev - me.ev) / bb;
    return {
      grade: 'blunder',
      loss: lossIn(lossBb, bb),
      lossBb,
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
  const bestOf = (rivals: readonly OptionFacts[]): OptionFacts => highestEv(rivals.filter((o) => o !== me)) ?? me;
  const strongest = bestOf(played(options));
  const rival = surelyAhead(facts, played(options), me);
  const sizeRival = classShare >= LIVE ? bestOf(played(peers)) : rival;
  const tol = balancedTolerance(facts, rival, me);
  const sizeTol = balancedTolerance(facts, sizeRival, me);

  const behind = (other: OptionFacts): number => Math.max(0, other.ev - classEv) / bb;
  const [classGap, rivalGap] = [behind(bestOption), behind(rival)];
  const sizeGap = Math.max(0, classEv - me.ev) / bb;
  const sizeShare = classShare > 0 ? me.freq / classShare : 0;
  // Frequencies of a hand that balanced play never brings here only excuse small gaps.
  const isKnownMix = isInRange(facts);
  const noiseOf = (other: OptionFacts): number => gapTolerance(facts, other, me);
  const mixExcuses = (gap: number, ...others: readonly OptionFacts[]): boolean =>
    isKnownMix || gap <= 3 * Math.max(...others.map(noiseOf));
  // What balanced play does often has more to say for it than a play it never makes.
  const mixIsFree = (gap: number, other: OptionFacts): boolean => gap <= mostNoise(potBb, 1) && mixExcuses(gap, other);
  const mayBeTheBest = classGap <= balancedTolerance(facts, strongest, me);
  const classFine = rivalGap <= tol || (classShare >= IN_MIX && (mayBeTheBest || mixIsFree(classGap, rival)));
  const sizeFine = sizeGap <= sizeTol || (me.freq >= LIVE && sizeShare >= IN_MIX && mixIsFree(sizeGap, sizeRival));

  const [classLoss, sizeLoss] = [classFine ? 0 : classGap, sizeFine ? 0 : sizeGap];
  const forClass = charge(facts, rival, me, classFine ? 0 : rivalGap, classLoss);
  const forSize = charge(facts, sizeRival, me, sizeLoss);
  const lossBb = forClass.loss + forSize.loss;
  const certain = forClass.certain + forSize.certain;
  const isUnsure = certain === 0;
  const free = classFine && sizeFine;
  let grade: Grade;
  if (free) {
    const top =
      !clearlyAhead(facts, me) &&
      isTop(classShare, Object.values(shares)) &&
      isTop(
        sizeShare,
        peers.map((o) => (classShare > 0 ? o.freq / classShare : 0)),
      );
    grade = top ? 'best' : 'good';
  } else {
    const excused =
      mixExcuses(classLoss + sizeLoss, rival, sizeRival) &&
      (classFine || classShare >= LIVE) &&
      (sizeFine || me.freq >= LIVE);
    grade = severity({ loss: isUnsure ? lossBb : certain, excused }, potBb, facts.tier, level);
    if (isUnsure) grade = oneStepMilder(grade);
    if (grade === 'blunder' && facts.street === 0 && classFine && lossBb < EXPENSIVE_BB) grade = 'mistake';
    // What a raise would have won in an estimated spot rests on a guess about who folds.
    // The harshest word is for what the price alone, or a play without a raise, can prove.
    if (grade === 'blunder' && facts.tier === 'estimate') {
      const provenLoss = Math.max(0, quietEv(facts) - me.ev) / bb;
      if (severity({ loss: provenLoss, excused }, potBb, facts.tier, level) !== 'blunder') grade = 'mistake';
    }
  }

  return {
    grade,
    loss: lossIn(lossBb, bb),
    lossBb,
    free,
    edge: grade === 'good' && me.freq < LIVE,
    sizeOnly: classFine && !sizeFine,
    best,
    // An obvious spot that was played wrong is an error like any other.
    trivial: obvious && free,
    ...(!free && isUnsure ? { unsure: true } : {}),
  };
}

/** In big blinds. A loss that has shrunk by less than this is still the same. */
const LEAST_CHANGE = 0.05;

/**
 * What balanced play calls an error gives nothing away against the players who
 * are really there. That their numbers are rough is no proof of it: the loss has
 * to be gone by the standards of balanced play as well, or at least half of it.
 */
function isGoodRead(raw: DecisionFacts, { lossBb }: Verdict): boolean {
  const real = asTheyPlay(raw);
  const top = real && highestEv(played(real.options));
  const me = real?.options[real.chosen];
  // Nobody's habits make it right to give up for nothing.
  if (!top || !me || (me.action.kind === 'fold' && raw.toCall === 0)) return false;
  const behind = (top.ev - me.ev) / raw.bb;
  const usual = gapTolerance(raw, raw.options[real.options.indexOf(top)], raw.options[raw.chosen]);
  return behind <= gapTolerance(real, top, me) && behind <= Math.max(usual, lossBb / 2) && lossBb - behind >= LEAST_CHANGE;
}

/** A lead of up to this share of the pot is not worth leaving balanced play for, or risking more, if it may be none at all. */
const SLIGHT = 0.05;

/**
 * The play to advise against the players who are really there, if one earns
 * clearly more than option number `play`. Of several that are about as good it is
 * the one that balanced play recommends, or else the one that risks the least.
 */
export function betterAgainstThem(facts: DecisionFacts, play: number): OptionFacts | undefined {
  const real = asTheyPlay(facts);
  const top = real && highestEv(played(real.options));
  const me = real?.options[play];
  if (!top || !me || !isClearlyBetter(real, top, me)) return undefined;
  const isAsGood = (o: OptionFacts): boolean =>
    top.ev - o.ev <= Math.min(gapTolerance(real, top, o) * real.bb, SLIGHT * real.pot) && isClearlyBetter(real, o, me);
  const all = facts.options.filter((_, i) => real.options[i] === top || isAsGood(real.options[i]));
  const usual = recommended(withSoundCalls(facts));
  return all.find(({ action }) => action === usual?.action) ?? all.reduce((least, o) => (o.action.to < least.action.to ? o : least));
}

/**
 * In cents: how much more the hero's play earns against the players who are really
 * there than the one balanced play recommends. 0 where that is nothing for sure.
 */
export function gainOverUsual(facts: DecisionFacts, { best }: Pick<Verdict, 'best'>): number {
  const real = asTheyPlay(facts);
  const [me, usual] = [real?.options[facts.chosen], real?.options[best]];
  return real && me && usual && isClearlyBetter(real, me, usual) ? me.ev - usual.ev : 0;
}

/** Balanced play sets the grade. What is right against these very players is excused, and nothing gets worse by it. */
export function verdict(facts: DecisionFacts, level: Level): Verdict {
  const balanced = balancedVerdict(facts, level);
  if (balanced.free || !isGoodRead(facts, balanced)) return balanced;
  const { unsure: _, ...rest } = balanced;
  return { ...rest, grade: 'good', loss: 0, lossBb: 0, free: true, sizeOnly: false, read: true };
}
