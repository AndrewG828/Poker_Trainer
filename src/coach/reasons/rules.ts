/** Broken rules, and decisions that are close or unusual but fine. */
import type { OptionFacts } from '@/brain/types';
import { CLEAR, equityWhenCalled, getsEnoughFolds, getsSomeFolds, isBlurred, isPreflop, isRiver, playsOn, priceIsGood, worth } from '../conditions';
import { findKind, highestEv, LIVE, ofClass, optionClass, played } from '../facts';
import { balancedTolerance, clearlyAhead, IN_MIX, looksWorse } from '../grade';
import { against, average, betWord, byLevel, chance, cost, doing, folds, foldsGot, hand, hardToTell, here, isVisible, often, opponent, playing, sizeOf, winsWhenCalled } from '../phrases';
import { isPlausible } from '../price';
import type { Spot } from '../spot';
import type { ActionClass } from '../types';
import { capital, percent } from '../words';
import type { Template } from './template';

/** From here on an option is a real half of the mix. */
const HALF = 0.35;

const CLASSES: readonly ActionClass[] = ['fold', 'passive', 'aggressive'];

/** The two halves of a real mix, the hero's first. */
interface Halves {
  readonly mine: string;
  readonly its: string;
  readonly shares: string;
  readonly isSize: boolean;
  /** In cents, between the values of the two. */
  readonly gap: number;
}

interface Half {
  readonly name: string;
  readonly options: readonly OptionFacts[];
}

/** Two kinds of play, or two sizes of one, that balanced play uses at least 35% each and that are worth the same. */
function mixedHalves(s: Spot): Halves | null {
  if (s.mode === 'correct') return null;
  const { options } = s.facts;
  const isEqual = (o: OptionFacts): boolean => Math.abs(o.ev - s.me.ev) <= balancedTolerance(s.facts, s.me, o) * s.facts.bb;
  /** Whoever hears that a kind of play is fine takes its usual size, so that one has to be. */
  const isFine = (kind: ActionClass): boolean => ofClass(options, kind).every((o) => o.freq < HALF || isEqual(o));
  const halves = (mine: Half, its: Half, other: OptionFacts, isSize: boolean): Halves => ({
    mine: mine.name,
    its: its.name,
    isSize,
    shares: `${mine.name} ${often(s, mine.options)} of the time and ${its.name} ${often(s, its.options)}`,
    gap: Math.abs(other.ev - s.me.ev),
  });
  const kindHalf = (kind: ActionClass): Half => ({ name: playing(s, kind), options: ofClass(options, kind) });
  const sizeHalf = (o: OptionFacts): Half => ({ name: doing(s, o), options: [o] });

  for (const kind of CLASSES) {
    const top = kind !== s.did && s.hand[kind] >= HALF && s.hand[s.did] >= HALF ? highestEv(played(ofClass(options, kind))) : undefined;
    if (top && isEqual(top) && isFine(kind) && isFine(s.did)) return halves(kindHalf(s.did), kindHalf(kind), top, false);
  }

  const size = ofClass(options, s.did).find((o) => o !== s.me && o.freq >= HALF && s.me.freq >= HALF && isEqual(o));
  return size ? halves(sizeHalf(s.me), sizeHalf(size), size, true) : null;
}

const mostFrequent = (options: readonly OptionFacts[]): OptionFacts | null =>
  options.reduce<OptionFacts | null>((top, o) => (top === null || o.freq > top.freq ? o : top), null);

/** One kind of play, with its size where balanced play has a favourite one. */
function named(s: Spot, kind: ActionClass): string {
  const top = mostFrequent(ofClass(s.facts.options, kind));
  return top && top.freq >= 0.7 * s.hand[kind] ? doing(s, top) : playing(s, kind);
}

/** The kinds of play this hand can take, the most frequent first. */
const byShare = (s: Spot): readonly ActionClass[] => [...CLASSES].sort((a, b) => s.hand[b] - s.hand[a]);

function usualPlay(s: Spot): string {
  const [first, second] = byShare(s).filter((kind) => kind !== s.did);
  return s.hand[first] >= 0.5 ? named(s, first) : `${named(s, first)} or ${named(s, second)}`;
}

const hasTwoChoices = (s: Spot): boolean => s.hand[byShare(s)[1]] >= HALF;

/** What balanced play mostly does here: one thing, or two where it has no clear favourite. */
function itsChoice(s: Spot): string {
  const [first, second] = byShare(s);
  return hasTwoChoices(s) ? `${named(s, first)} or ${named(s, second)}` : named(s, first);
}

/** Size balanced play mostly takes for this kind of action, other than the hero's. */
const usualSize = (s: Spot): OptionFacts | null =>
  mostFrequent(ofClass(s.facts.options, s.did).filter((o) => o !== s.me));

function sizeOfItsBets(s: Spot): string | null {
  if (s.did !== 'aggressive' || s.me.freq >= LIVE) return null;
  const share = (isOther: (o: OptionFacts) => boolean): number =>
    ofClass(s.facts.options, s.did).reduce((sum, o) => sum + (isOther(o) ? o.freq : 0), 0);
  const smaller = share((o) => o.action.to < s.me.action.to);
  const larger = share((o) => o.action.to > s.me.action.to);
  if (Math.min(smaller, larger) >= 0.25 * s.hand[s.did]) return 'smaller or larger';
  return smaller > larger ? 'smaller' : 'larger';
}

/** Balanced play almost never does this, although it is worth the same. */
const isUnusual = (s: Spot): boolean =>
  s.verdict.edge && s.hand[s.did] < LIVE && s.me.ev - s.best.ev <= s.tolerance;

/** The close call is whether to play the hand at all, not how. */
const isAboutPlaying = (s: Spot): boolean => (s.did === 'fold') !== (optionClass(s.best) === 'fold');

/** Why another play or size than the usual one is fine, for the end of a sentence. */
const whyFine = (s: Spot, gap: number, compared = 'the two'): string =>
  isBlurred(s, gap) ? hardToTell(s, gap, compared) : 'the difference is too small to matter';

/** The same after a sentence with the choice of balanced play in it. */
const whyUnusualIsFine = (s: Spot): string => whyFine(s, s.behindBest, hasTwoChoices(s) ? 'all three' : 'the two');

/** Why a raise is even better than a call, for the second half of a sentence. */
function whyRaise(s: Spot): string {
  if (equityWhenCalled(s) >= 0.55) return `you win ${winsWhenCalled(s)} even when called`;
  if (getsEnoughFolds(s) && getsSomeFolds(s)) {
    return `${folds(s)} ${foldsGot(s)} of the time and you win ${winsWhenCalled(s)} when called`;
  }
  return `it is worth about ${average(s, overCall(s))} more than a call`;
}

/** What the best option earns beyond a call. */
const overCall = (s: Spot): number => s.best.ev - (findKind(s.facts, 'call')?.ev ?? 0);

/** The best option is not better than what the hero did, as far as anybody can tell. */
const isLevel = (s: Spot): boolean => !isVisible(s, s.behindBest) || (s.behindBest <= s.tolerance && !isBlurred(s));

export const RULES: readonly Template[] = [
  {
    id: 'FREE_FOLD',
    play: null,
    fixes: ['fold'],
    praises: false,
    when: (s) => !s.facing && s.did === 'fold',
    headline: () => 'Checking was free',
    body: (s) =>
      isVisible(s, s.verdict.loss)
        ? [
            `There was nothing to call, so staying in costs nothing. Folding threw away a hand worth ${cost(s)}.`,
            `Never fold when you can check. This hand was still worth ${cost(s)}, and staying in was free.`,
          ]
        : [
            'There was nothing to call, so a check costs nothing. Never fold when you can check.',
            `Never fold when you can check. Staying in was free${isRiver(s) ? '' : ', and the next card can always help'}.`,
          ],
    terms: ['ev'],
    topics: ['options'],
  },
  {
    id: 'FOLD_NUTS',
    play: null,
    fixes: ['fold'],
    praises: false,
    when: (s) => isRiver(s) && s.facing && s.did === 'fold' && s.had >= 0.995,
    headline: () => 'Never fold the best hand',
    body: (s) => {
      const isSure = s.had > 1 - 1e-6;
      const gone = `folding gave up ${cost(s)}`;
      return [
        `${isSure ? 'Nothing' : 'Hardly anything'} ${s.solo ? opponent(s) : 'anyone'} can have here beats you. ${capital(gone)}.`,
        `${isSure ? 'You held the winning hand every time in this spot' : `You win ${chance(s)} of the time here`}. Any call or raise makes money; ${gone}.`,
      ];
    },
    terms: ['ev'],
    topics: ['price', 'options'],
  },
  {
    // The raise that was best is only half of the lesson where a call was right already.
    id: 'FOLD_STRONG',
    play: 'aggressive',
    fixes: ['fold'],
    praises: false,
    when: (s) => s.facts.spot !== 'open' && priceIsGood(s),
    headline: () => 'Too good to fold: raise',
    body: (s) => {
      const need = percent(s.need);
      // With players still to act the figure is not the whole story, so it says what it counts.
      const had = isPreflop(s) && s.facts.behind > 0 ? `${chance(s)} ${against(s)}` : chance(s);
      const loss = cost(s);
      const better = doing(s, s.best);
      if (!isVisible(s, overCall(s))) {
        return [`Folding was the mistake: you had ${had} when ${need} was enough, and gave up ${loss}. Calling and ${better} are both right.`];
      }
      return [
        `Folding was the mistake: you had ${had} when ${need} was enough, and gave up ${loss}. ${capital(better)} is best: ${whyRaise(s)}.`,
        // What the hand wins later can make it a call that is only just worth its price today.
        ...(percent(s.had) === need
          ? []
          : [`You needed only ${need} and had ${had}, so folding gave up ${loss}. Calling was already right, and ${better} is even better: ${whyRaise(s)}.`]),
      ];
    },
    terms: ['pot-odds', 'equity'],
    topics: ['price', 'folds'],
  },
  {
    id: 'ROUGH_EDGE',
    play: null,
    fixes: [],
    praises: true,
    when: (s) => looksWorse(s.facts, s.verdict),
    headline: (s) => (optionClass(s.best) === s.did ? 'Right idea, unusual size' : `Unusual, and ${playing(s, optionClass(s.best))} looks better`),
    body: (s) => {
      const [choice, best, size] = [itsChoice(s), doing(s, s.best), sizeOfItsBets(s)];
      const better = `looks better by about ${average(s, s.behindBest)}, but the numbers are too rough to call this a mistake.`;
      if (size && s.hand.aggressive >= LIVE && s.hand.aggressive < HALF) {
        const bets = often(s, ofClass(s.facts.options, 'aggressive'));
        return byLevel(s, {
          beginner: [`The normal choice here is ${choice}, and a ${betWord(s)} is usually ${size}. ${capital(best)} ${better}`],
          standard: [`Balanced play prefers ${choice} with this hand and ${betWord(s)}s ${bets} of the time, but ${size}. ${capital(best)} ${better}`],
        });
      }
      const but = `${choice === best ? 'That' : capital(best)} ${better}`;
      return byLevel(s, {
        beginner: [`The normal choice here is ${choice}. ${but}`],
        standard: [`Balanced play almost never does this: its choice is ${choice}. ${but}`, `Balanced play prefers ${choice} with this hand. ${but}`],
      });
    },
    terms: ['ev'],
    topics: ['options'],
  },
  {
    id: 'MIXED',
    play: null,
    fixes: [],
    praises: true,
    when: (s) => mixedHalves(s) !== null,
    headline: (s) => (mixedHalves(s)?.isSize ? 'Both sizes are fine' : 'Both plays are fine'),
    body: (s) => {
      const mix = mixedHalves(s);
      if (!mix) return [];
      const both = `${mix.mine} and ${mix.its}`;
      const isOnTheLine = s.span === null && Math.abs(worth(s) - s.need) <= CLEAR && isPlausible(s.likes, s.had);
      const isCallOrFold = both.includes('folding') && both.includes('calling') && isOnTheLine;
      const line = `Right on the line: you needed ${percent(s.need)} and this hand ${playsOn(s) ? 'plays like' : 'has'} ${percent(worth(s))}.`;
      if (isBlurred(s, mix.gap)) {
        return byLevel(s, {
          beginner: [`${capital(both)} are both fine with this hand. ${capital(hardToTell(s, mix.gap))}.`],
          standard: [`Balanced play mixes here, ${mix.shares}. ${capital(hardToTell(s, mix.gap))}.`],
        });
      }
      return byLevel(s, {
        beginner: [
          isCallOrFold ? `${line} Calling and folding are worth the same.` : `${capital(both)} are worth the same with this hand.`,
          `Too close to matter: ${both} earn the same on average.`,
        ],
        standard: [
          isCallOrFold
            ? `${line} Balanced play mixes: ${mix.shares}.`
            : `Balanced play mixes here, ${mix.shares}, and both are worth the same.`,
          `Too close to matter: balanced play is ${mix.shares}. Neither gives anything away.`,
        ],
      });
    },
    terms: ['mixed-strategy'],
    topics: ['price', 'options'],
  },
  {
    id: 'PART_OF_MIX',
    play: null,
    fixes: [],
    praises: true,
    when: (s) =>
      s.mode === 'praise' &&
      s.verdict.grade !== 'best' &&
      s.me.freq >= IN_MIX &&
      // A play that looks better on paper but is chosen less often is no advice.
      s.best.freq >= s.me.freq &&
      s.behindBest > s.certainGap &&
      isVisible(s, s.behindBest),
    headline: () => 'Fine, but not the top play',
    body: (s) => {
      const more = `${doing(s, s.best)} earns about ${average(s, s.behindBest)} more`;
      return byLevel(s, {
        beginner: [
          `This is fine now and then. ${capital(more)}, so make that your normal play.`,
          `Not a mistake, but ${more} on average.`,
        ],
        standard: [
          `Balanced play does this ${often(s, [s.me])} of the time with this hand, so it is no mistake. ${capital(more)}.`,
          `Part of the mix: balanced play is ${doing(s, s.me)} ${often(s, [s.me])} of the time. ${capital(more)}, so lean towards that.`,
        ],
      });
    },
    terms: ['mixed-strategy', 'ev'],
    topics: ['options'],
  },
  {
    id: 'ROUGH_NUMBERS',
    play: null,
    fixes: [],
    praises: true,
    when: (s) => s.mode === 'praise' && s.me.freq >= HALF && clearlyAhead(s.facts, s.me) !== null,
    headline: () => 'Too close to be sure',
    body: (s) => {
      const other = doing(s, clearlyAhead(s.facts, s.me) ?? s.best);
      const share = s.me.freq >= 0.5 ? 'most of the time' : `${often(s, [s.me])} of the time`;
      return byLevel(s, {
        beginner: [
          `This is a normal play with this hand, although ${other} looks better on paper. The numbers are too rough to tell the two apart.`,
          `On paper ${other} looks better, but this is a normal play with this hand. The numbers are too rough to say which is right.`,
        ],
        standard: [
          `Balanced play does this ${share}, although ${other} looks better on paper. The numbers are too rough to tell the two apart.`,
          `On paper ${other} looks better, but balanced play does this ${share}. The numbers are too rough to say which is right.`,
        ],
      });
    },
    terms: ['mixed-strategy'],
    topics: ['options'],
  },
  {
    id: 'OPEN_EDGE',
    play: null,
    fixes: [],
    praises: true,
    when: (s) => s.facts.spot === 'open' && isUnusual(s) && isAboutPlaying(s),
    headline: () => 'Right on the edge',
    body: (s) => {
      const seat = `${hand(s)} ${here(s)}`;
      return byLevel(s, {
        beginner: [
          `The usual play with ${seat} is ${itsChoice(s)}, but ${whyUnusualIsFine(s)}.`,
          `This hand sits on the border. ${capital(itsChoice(s))} is the normal play, but ${whyUnusualIsFine(s)}.`,
        ],
        standard: [
          `Balanced play prefers ${itsChoice(s)} with ${seat}, but ${whyUnusualIsFine(s)}.`,
          `This hand sits on the border of the range. Balanced play leans towards ${itsChoice(s)}, but ${whyUnusualIsFine(s)}.`,
        ],
      });
    },
    terms: ['range'],
    topics: ['options'],
  },
  {
    id: 'EDGE',
    play: null,
    fixes: [],
    praises: true,
    when: isUnusual,
    headline: () => 'Unusual, but fine',
    body: (s) =>
      byLevel(s, {
        beginner: [
          `The normal choice here is ${itsChoice(s)}, but ${whyUnusualIsFine(s)}.`,
          `Most of the time ${itsChoice(s)} is the choice here. This time ${whyUnusualIsFine(s)}.`,
        ],
        standard: [
          `Balanced play almost never does this: its choice is ${itsChoice(s)}. Still, ${whyUnusualIsFine(s)}.`,
          `Balanced play prefers ${itsChoice(s)} with this hand, but ${whyUnusualIsFine(s)}.`,
        ],
      }),
    terms: ['ev'],
    topics: ['options'],
  },
  {
    id: 'SIZE_EDGE',
    play: null,
    fixes: [],
    praises: true,
    // Where balanced play mostly checks, it takes more than another size to make the bet the right idea.
    when: (s) => s.verdict.edge && s.did === 'aggressive' && s.hand.aggressive >= HALF && usualSize(s) !== null,
    headline: () => 'Right idea, unusual size',
    body: (s) => {
      const usual = usualSize(s) ?? s.best;
      const [size, gap] = [sizeOf(s, usual), Math.max(0, usual.ev - s.me.ev)];
      return [
        `The more common size is ${size}, but ${whyFine(s, gap)}.`,
        `The usual size here is ${size}. ${isBlurred(s, gap) ? `Yours looks weaker, but ${hardToTell(s, gap)}` : 'Yours is worth about the same'}.`,
      ];
    },
    terms: ['ev'],
    topics: ['options'],
  },
  {
    id: 'RARE_BUT_FINE',
    play: null,
    fixes: [],
    praises: true,
    when: (s) =>
      s.mode === 'praise' && s.verdict.grade !== 'best' && s.hand[s.did] < HALF && s.hand[s.did] >= LIVE,
    headline: () => 'Less common, still fine',
    body: (s) => {
      const usual = usualPlay(s);
      const share = often(s, ofClass(s.facts.options, s.did));
      const size = sizeOfItsBets(s);
      if (size) {
        const fine = `Still, ${whyFine(s, s.behindBest)}.`;
        return byLevel(s, {
          beginner: [`The usual play is ${usual}, and a ${betWord(s)} is usually ${size}. ${fine}`],
          standard: [`Balanced play prefers ${usual} with this hand and ${betWord(s)}s ${share} of the time, but ${size}. ${fine}`],
        });
      }
      if (!isLevel(s)) {
        return byLevel(s, {
          beginner: [`${capital(usual)} is the more common play here, but now and then this one is fine too.`],
          standard: [`This is part of the mix: balanced play does it ${share} of the time with this hand and prefers ${usual}.`],
        });
      }
      return byLevel(s, {
        beginner: [
          `The usual play is ${usual}, but this one gives nothing away.`,
          `${capital(usual)} is the more common choice here. Doing this now and then costs nothing.`,
        ],
        standard: [
          `Balanced play does this ${share} of the time with this hand, and it costs nothing.`,
          `Balanced play prefers ${usual} here and does this ${share} of the time. It is worth about the same.`,
        ],
      });
    },
    terms: ['mixed-strategy'],
    topics: ['options'],
  },
];
