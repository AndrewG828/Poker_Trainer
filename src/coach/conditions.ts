/** Triggers that several reasons share. Each one can be measured in the facts. */
import type { RangeClass, VillainFacts } from '@/brain/types';
import { rankOf, suitOf } from '@/poker/cards';
import { callEndsBetting, foldsAreKnown } from './facts';
import { IN_MIX } from './grade';
import { isPlausible } from './price';
import type { Spot } from './spot';
import { isOnePair, isPair } from './words';

/** Three points of the pot. Less than that is a close call. */
export const CLEAR = 0.03;

/**
 * Another option looks better by an amount that everybody can read in the table
 * of options. If a verdict forgives it, only the error of the numbers can be the
 * reason, so a text must not call it nothing.
 */
export const isBlurred = (s: Spot, gap: number = s.behindBest): boolean =>
  gap > Math.max(0.1 * s.facts.bb, 0.02 * s.facts.pot);

export const isPreflop = (s: Spot): boolean => s.facts.street === 0;
export const isRiver = (s: Spot): boolean => s.facts.street === 3;
export const hasCardsToCome = (s: Spot): boolean => s.facts.street === 1 || s.facts.street === 2;
/** There are cards to come and chips left to bet on them. */
export const hasMoreStreets = (s: Spot): boolean => !isRiver(s) && s.leftAfterCall > 0;

/* Price */

export const facesAllIn = (s: Spot): boolean => callEndsBetting(s.facts);
/** Nothing can follow a call but the showdown, so the win chance is all it is worth. */
const callEndsHand = (s: Spot): boolean => s.facts.behind === 0 && (facesAllIn(s) || isRiver(s));
/** The rest of the hand changes what a call is worth, and a percentage can say how much. Above the whole pot none can. */
export const playsOn = (s: Spot): boolean => !callEndsHand(s) && s.likes < 0.995;
/** What counts against the price. */
export const worth = (s: Spot): number => (playsOn(s) ? s.likes : s.had);

export const priceIsGood = (s: Spot): boolean => s.facing && s.had >= s.need && s.likes >= s.need + CLEAR;
export const priceIsBad = (s: Spot): boolean => s.facing && s.had < s.need && s.likes <= s.need - CLEAR;
/** What the hand is worth above the price, in whole points: a text can argue with a difference only if its numbers show it. */
export const sparePoints = (s: Spot): number => Math.round(worth(s) * 100) - Math.round(s.need * 100);
/** Enough on paper, not enough once the rest of the hand is played. */
export const fallsShort = (s: Spot): boolean =>
  s.facing && s.had >= s.need && sparePoints(s) < 0 && isPlausible(s.likes, s.had);
/** The same where so much gets lost that no figure for it is worth printing. */
export const fallsFarShort = (s: Spot): boolean =>
  s.facing && s.had >= s.need && s.leftAfterCall > 0 && s.likes < s.need && !isPlausible(s.likes, s.had);

/* Folds */

export const equityWhenCalled = (s: Spot): number => s.answer?.equityWhenCalled ?? 0;

/** Folds beyond what the bet needs, in the whole points a text prints: "gets 24%, needs 24%" proves nothing. */
const spareFolds = (s: Spot): number =>
  s.folds ? Math.round(s.folds.folds * 100) - Math.round(s.folds.needed * 100) : 0;
const foldsHelp = (s: Spot): boolean => s.folds?.foldsHelp === true;
export const getsEnoughFolds = (s: Spot): boolean => foldsHelp(s) && spareFolds(s) > 0;
export const getsJustEnoughFolds = (s: Spot): boolean => foldsHelp(s) && spareFolds(s) === 0;
/** One or two points short prove nothing where balanced play bets now and then. */
export const lacksFolds = (s: Spot): boolean => foldsHelp(s) && spareFolds(s) < (s.hand.aggressive >= IN_MIX ? -2 : 0);
/** Without a bet the hand is worth about the whole pot already, or more. */
export const isWorthThePot = (s: Spot): boolean => s.folds !== null && !s.folds.foldsHelp;
/** Folds that are worth mentioning. */
export const getsSomeFolds = (s: Spot): boolean => foldsAreKnown(s.facts) && (s.answer?.fold ?? 0) >= 0.1;
/** Folds that are a reason of their own. */
export const getsManyFolds = (s: Spot): boolean => foldsAreKnown(s.facts) && (s.answer?.fold ?? 0) >= 0.25;
/** Chance the folding hands had to beat the hero. */
export const equityOfFolders = (s: Spot): number => 1 - (s.bet?.response?.equityWhenFolded ?? 1);

/* Cards */

const hasDraw = (s: Spot): boolean => s.holding?.flushDraw === true || s.holding?.straightDraw != null;

/** Behind now, with a real draw that comes in often enough to matter. */
export const isDraw = (s: Spot): boolean =>
  hasCardsToCome(s) && s.ahead < 0.5 && (s.facts.next?.hit ?? 0) >= 0.15 && hasDraw(s);

/** As many outs as an open straight draw or more. The hand may already be a pair that is often ahead. */
export const isStrongDraw = (s: Spot): boolean => hasCardsToCome(s) && hasDraw(s) && (s.facts.next?.outs ?? 0) >= 8;

/** Chance that one of the outs comes by the river, if the hero sees it. */
const hitByRiver = (s: Spot): number => {
  const hit = s.facts.next?.hit ?? 0;
  return s.facts.street === 1 ? 1 - (1 - hit) ** 2 : hit;
};

/** A draw that rarely wins without coming in, so its price is all that counts. */
export const hasToHit = (s: Spot): boolean => isDraw(s) && s.ahead < 0.3 && hitByRiver(s) >= 0.7 * s.had;

export const isSuited = (s: Spot): boolean => suitOf(s.facts.hole[0]) === suitOf(s.facts.hole[1]);
export const isSmallPair = (s: Spot): boolean => isPair(s.facts.hole) && rankOf(s.facts.hole[0]) <= 5;

/** How likely the next card is to change the board. */
export const volatility = (s: Spot): number => s.facts.next?.volatility ?? 0;

/** A pair or better, made with at least one of the hero's own cards. */
export const isMade = (s: Spot): boolean => s.holding !== null && s.holding.made !== 'high-card' && s.holding.made !== 'board';

/* The other side */

/** What everybody wins on average when no side has the better hands: half the pot against one opponent. */
export const evenShare = (s: Spot): number => 1 / (s.facts.opponents + 1);

export const classShare = (s: Spot, key: RangeClass): number =>
  s.rival?.classes.find((c) => c.key === key)?.share ?? 0;

/** A bet with this hand is a bluff. Two pair or better never is, however many better hands there are. */
export const isBluff = (s: Spot): boolean =>
  s.had < 0.35 && (s.holding === null || !isMade(s) || isOnePair(s.holding.made));

/** Flush draws and open straight draws of the main opponent. */
export const drawShare = (s: Spot): number => classShare(s, 'flush-draw') + classShare(s, 'straight-draw');

/**
 * Many cards change the board, and that matters. K-7-2 with two spades is still
 * quiet at 35%; from J-4-2 with two spades on it is nearly half of the deck, a
 * little less where the hero holds some of those cards. The cards alone are no
 * proof, or a set would be shaky on such a board: worse hands have to get ahead
 * often enough, or a good part of them has to be draws.
 */
export const isShaky = (s: Spot): boolean =>
  hasCardsToCome(s) && volatility(s) >= 0.4 && ((s.facts.next?.danger ?? 0) >= 0.07 || drawShare(s) >= 0.1);

const AIR: ReadonlySet<RangeClass> = new Set<RangeClass>(['flush-draw', 'straight-draw', 'ace-high', 'nothing']);

/** Share of a range that holds no pair yet. */
export const airShare = (v: VillainFacts): number =>
  v.classes.reduce((sum, c) => sum + (AIR.has(c.key) ? c.share : 0), 0);

/**
 * On the river, one opponent bets, and at least nine in ten of the hands the hero
 * beats are bluffs: the win chance and the share of bluffs are the same number then.
 */
export function beatsOnlyBluffs(s: Spot): boolean {
  if (!isRiver(s) || !s.facing || !s.solo || !s.rival || s.had >= 0.75) return false;
  const beaten = s.rival.classes.map((c) => ({ isAir: AIR.has(c.key), mass: c.share * c.beaten }));
  const all = beaten.reduce((sum, c) => sum + c.mass, 0);
  const air = beaten.reduce((sum, c) => sum + (c.isAir ? c.mass : 0), 0);
  return all > 0 && air >= 0.9 * all;
}
