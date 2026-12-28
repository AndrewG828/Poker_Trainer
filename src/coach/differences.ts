/**
 * What is different against the players who are really there. Two plays of one
 * decision are compared twice, in balanced play and against these players, and
 * the difference that moves them apart the most is told, with both its numbers.
 */
import type { BotStyle, DecisionFacts, OptionFacts } from '@/brain/types';
import type { Cents } from '@/poker/types';
import { facesAllIn, hasMoreStreets, isDraw, isPreflop } from './conditions';
import { addedBy, foldsAreKnown, optionClass } from './facts';
import { EAGER, LOOSE, named, PASSIVE, say, TIGHT, type Player } from './people';
import { average, betWord, doing, isVisible, move, theBet, toBeatQuiet } from './phrases';
import { foldMaths, isPlausible, playsLike } from './price';
import type { Spot } from './spot';
import type { ActionClass } from './types';
import { cardHash, choose } from './wording';
import { percent } from './words';

export interface Comparison {
  /** The decision in balanced play. */
  readonly s: Spot;
  /** The same decision against these players. */
  readonly real: DecisionFacts;
  readonly players: readonly Player[];
  /** Index of the play that the words argue for, and of the one it is compared with. */
  readonly play: number;
  readonly other: number;
}

/** What it is about: how often they fold, what they call with, what they hold, what they do after a check or a call, or only what it all comes to. */
type Subject = 'folds' | 'calls' | 'hands' | 'later' | 'result';

export interface Difference {
  readonly about: Subject;
  /** More folds, or a better chance or result for the hero, than against balanced play. */
  readonly isMore: boolean;
  /** Index of the play that it makes better or worse. */
  readonly on: number;
  /** For the middle of a sentence: "Otis calls far too much: they fold to this bet 12% of the time, not 41%" */
  readonly text: string;
}

type Told = Omit<Difference, 'on'>;

/** For the play that is argued for, or against it. */
type Direction = 1 | -1;

/** How much more the one play is worth than the other, in cents: in balanced play, and against these players. */
export const usualGain = ({ s: { facts }, play, other }: Comparison): Cents => facts.options[play].ev - facts.options[other].ev;
export const realGain = ({ real, play, other }: Comparison): Cents => real.options[play].ev - real.options[other].ev;

/** In cents: results this close are about the same to a reader who sees both of them. */
export const closeness = ({ real }: Comparison): number => Math.max(0.02 * real.pot, 0.1 * real.bb);
export const isAhead = (c: Comparison): boolean => realGain(c) > closeness(c);
export const isBehind = (c: Comparison): boolean => realGain(c) < -closeness(c);

/** An option in balanced play and against these players. */
interface Pair {
  readonly usual: OptionFacts;
  readonly now: OptionFacts;
}

const pairOf = ({ s, real }: Comparison, i: number): Pair => ({ usual: s.facts.options[i], now: real.options[i] });
const isBetter = ({ usual, now }: Pair): boolean => now.ev > usual.ev;

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

const those = (players: readonly Player[], styles: ReadonlySet<BotStyle>): readonly Player[] => players.filter(({ style }) => styles.has(style));

/** In whole points, as a reader sees it. */
const points = (now: number, usual: number): number => Math.round(100 * now) - Math.round(100 * usual);

/** Fewer points than this are nothing to talk about. */
const VISIBLE = 3;
/** From here on a difference is plain to see at the table. */
const PLAIN = 10;

const howMuch = (by: number): string => (Math.abs(by) >= 20 ? 'far too' : Math.abs(by) >= 8 ? 'too' : 'a little too');

/** The one who bet, if they are one of these players. */
const bettorOf = ({ s, players }: Comparison): Player | undefined => players.find(({ seat }) => seat === s.facts.bettor);

const phrase = ({ s }: Comparison, players: readonly Player[], ways: readonly string[]): string => say(players, choose(ways, cardHash(s.facts)));

/* ------------------------------------------------------------------ */
/* Bets                                                                */
/* ------------------------------------------------------------------ */

/** Two sizes of the same play. Then every bet needs its size, or nobody knows which one is meant. */
const isAboutSize = ({ real, play, other }: Comparison): boolean => [play, other].every((i) => optionClass(real.options[i]) === 'aggressive');

/**
 * What the hero did is "this bet", what they could have done "a half-pot bet" or
 * "a raise": how high would mostly be only one more number in the sentence.
 */
export function betAt(c: Comparison, i: number): string {
  const { s } = c;
  const o = s.facts.options[i];
  if (i === s.facts.chosen) return o.allIn ? 'this all-in' : `this ${betWord(s)}`;
  return o.allIn || o.action.kind === 'bet' || isAboutSize(c) ? theBet(s, o) : `a ${betWord(s)}`;
}

/** Why they fold more often than balanced play, or less often. Null where nothing about these players explains it. */
function foldHabit(c: Comparison, { usual, now }: Pair, by: number): string | null {
  const { s, players } = c;
  if (by > 0) {
    const tight = those(players, TIGHT);
    if (tight.length > 0) return phrase(c, tight, [`*folds ${howMuch(by)} often`, `*gives up ${howMuch(by)} easily`]);
    return weakRange(c, by);
  }
  const loose = those(players, LOOSE);
  if (loose.length === 0) return strongRange(c, by);
  const calling = (o: OptionFacts): number => 1 - (o.response?.fold ?? 0) - (o.response?.raise ?? 0);
  if (calling(now) < calling(usual)) {
    const raisers = those(loose, EAGER);
    return raisers.length > 0 ? say(raisers, `*raises ${howMuch(by)} often`) : say(loose, '*raises more often here than balanced play');
  }
  const isStubborn = s.solo && (now.response?.fold ?? 1) <= 0.15;
  return phrase(c, loose, [`*calls ${howMuch(by)} much`, isStubborn ? 'hardly ever *folds' : `*gives up ${howMuch(by)} rarely`]);
}

/** What the folds mean for the bet, for the end of the sentence. */
function afterFolds(c: Comparison, { usual, now }: Pair, by: number): string {
  const { fold, equityWhenCalled } = now.response ?? { fold: 0, equityWhenCalled: 0 };
  const isGood = isBetter({ usual, now });
  if (by > 0 && !isGood) return fold >= 0.7 ? ', so it rarely gets paid' : ', so it gets paid less often';
  if (by < 0 && isGood) return equityWhenCalled >= 0.5 ? `, and you win ${percent(equityWhenCalled)} when called` : '';
  // How many folds a bet needs is a question of betting at all, not of its size.
  const maths = isAboutSize(c) ? null : foldMaths(c.real, now);
  if (!maths?.foldsHelp || maths.needed === 0) return '';
  const spare = points(fold, maths.needed);
  if (isGood ? spare <= 0 : spare >= 0) return '';
  const aim = c.s.facing ? toBeatQuiet(c.s, c.real) : '';
  return `, and ${aim && 'here '}it needs ${percent(maths.needed)}${aim}`;
}

/** What a bet is worth on average once somebody stays in. Raises and later streets are part of it. */
function worthCalled({ ev, response }: OptionFacts, pot: Cents): number | null {
  const fold = response?.fold ?? 1;
  return fold < 0.99 ? (ev - fold * pot) / (1 - fold) : null;
}

/** A small difference is only a reason if it accounts for this much of what it is given for. A plain one always is: it shows in all that follows. */
const MOSTLY = 0.5;

/** How much of the change in what a bet is worth comes from their folds, and how much from the hero's win chance when they call. */
function shares({ s: { facts } }: Comparison, { usual, now }: Pair): { readonly folds: number; readonly wins: number } {
  const [before, after] = [usual.response, now.response];
  if (!before || !after) return { folds: 0, wins: 0 };
  const change = now.ev - usual.ev;
  const called = [usual, now].map((o) => worthCalled(o, facts.pot)).filter((worth) => worth !== null);
  const worth = called.reduce((sum, x) => sum + x, 0) / Math.max(1, called.length);
  const potWhenCalled = facts.pot + 2 * addedBy(facts, now) - facts.toCall;
  const staysIn = 1 - (before.fold + after.fold) / 2;
  return {
    folds: ((after.fold - before.fold) * (facts.pot - worth)) / change,
    wins: (staysIn * (after.equityWhenCalled - before.equityWhenCalled) * potWhenCalled) / change,
  };
}

function betting(c: Comparison, pair: Pair, i: number): Told | null {
  const { s } = c;
  const [now, usual] = [pair.now.response, pair.usual.response];
  if (!now || !usual) return null;
  const share = shares(c, pair);
  const folds = points(now.fold, usual.fold);
  const wins = points(now.equityWhenCalled, usual.equityWhenCalled);
  // A good hand wants to be called, and whoever calls this bet pays the next one as well.
  const isPaid = now.equityWhenCalled >= 0.5 && folds < 0 === isBetter(pair);
  const foldsExplain = foldsAreKnown(s.facts) && Math.abs(folds) >= VISIBLE && (share.folds >= MOSTLY || isPaid);
  const winsExplain = Math.abs(wins) >= VISIBLE && share.wins >= (Math.abs(wins) >= PLAIN ? 0 : MOSTLY);
  if (foldsExplain && (!winsExplain || Math.abs(folds) >= Math.abs(wins))) {
    const habit = foldHabit(c, pair, folds);
    const who = s.solo ? (habit ? 'they fold' : `${named(c.players)} folds`) : 'everyone folds';
    const figures = `${who} to ${betAt(c, i)} ${percent(now.fold)} of the time, not ${percent(usual.fold)}${afterFolds(c, pair, folds)}`;
    return { about: 'folds', isMore: folds > 0, text: habit ? `${habit}: ${figures}` : figures };
  }
  if (!winsExplain) return null;
  const isClear = !isAboutSize(c) && (i === c.play || i === s.facts.chosen);
  const called = isClear ? 'when called' : `when ${betAt(c, i)} is called`;
  const figures = `you win ${percent(now.equityWhenCalled)} ${called}, not ${percent(usual.equityWhenCalled)}`;
  return { about: 'calls', isMore: wins > 0, text: `${callHabit(c, now.fold, wins)}: ${figures}` };
}

/** What they call with, compared with balanced play. */
function callHabit(c: Comparison, fold: number, by: number): string {
  const fitting = those(c.players, by > 0 ? LOOSE : TIGHT);
  if (fitting.length === 0 || Math.abs(by) < PLAIN) {
    return say(fitting.length > 0 ? fitting : c.players, `*calls with ${by > 0 ? 'weaker' : 'stronger'} hands than balanced play`);
  }
  if (by < 0) return phrase(c, fitting, ['only *calls with strong hands', '*calls only when they have it']);
  const many = '*calls with far too many weak hands';
  return phrase(c, fitting, c.s.solo && fold <= 0.35 ? ['*calls with almost anything', many] : [many]);
}

/* ------------------------------------------------------------------ */
/* Hands                                                               */
/* ------------------------------------------------------------------ */

/** What the bettor did: "bets", "goes all-in". */
const bets = (s: Spot): string => (facesAllIn(s) ? 'goes all-in' : move(s));
/** And with "they" in front: "bet", "go all-in" */
export const bet = (s: Spot): string => (facesAllIn(s) ? 'go all-in' : move(s).slice(0, -1));
/** Whoever only called the blind has bet nothing. */
export const isLimp = (s: Spot): boolean => s.facts.spot === 'vs-limp';
/** In front of the hands they do it with: "bets with", "plays" */
const betsWith = (s: Spot): string => (isLimp(s) ? 'plays' : `${bets(s)} with`);

/**
 * Weaker hands than balanced play has here, by so many points. A habit has to be
 * plain to see, and the style has to be known for it.
 */
function weakRange(c: Comparison, by: number): string | null {
  const { s, players } = c;
  const isPlain = Math.abs(by) >= PLAIN;
  const bettor = bettorOf(c);
  if (bettor) {
    if (!isPlain || !EAGER.has(bettor.style)) return `${bettor.name} ${betsWith(s)} weaker hands than balanced play`;
    return phrase(c, [bettor], bettor.style === 'maniac' ? [`${betsWith(s)} almost anything`, `${bets(s)} with or without a hand`] : [`${betsWith(s)} far too many weak hands`]);
  }
  const loose = those(players, LOOSE);
  if (loose.length === 0 || isPreflop(s)) return null;
  return isPlain ? phrase(c, loose, ['*gets here with almost anything', '*gets here with far too many weak hands']) : say(loose, '*holds weaker hands here than balanced play');
}

/** Stronger ones. */
function strongRange(c: Comparison, by: number): string | null {
  const { s, players } = c;
  const isPlain = Math.abs(by) >= PLAIN;
  const bettor = bettorOf(c);
  if (bettor) {
    if (!isPlain || EAGER.has(bettor.style)) return `${bettor.name} ${betsWith(s)} stronger hands than balanced play`;
    return phrase(c, [bettor], bettor.style === 'nit' ? [`only ${betsWith(s)} strong hands`, `waits for a strong hand before they ${bet(s)}`] : [`rarely ${bets(s)} without a strong hand`]);
  }
  const tight = those(players, TIGHT);
  if (tight.length === 0 || isPreflop(s)) return null;
  return isPlain ? say(tight, 'only *gets here with strong hands') : say(tight, '*holds stronger hands here than balanced play');
}

/** A win chance is exact to the point, so fewer of them are worth a word than of folds. */
const HANDS_APART = 2;
/** How much a play puts at stake. */
const STAKE: Readonly<Record<ActionClass, number>> = { fold: 0, passive: 1, aggressive: 2 };

/**
 * The hero's win chance against what they really hold. A better one speaks for
 * putting more in and a worse one for putting in less. Null where it is no reason
 * for the play that the numbers have moved towards.
 */
function hands(c: Comparison, pair: Pair, direction: Direction): Told | null {
  const { s, real, players, play, other } = c;
  const by = points(real.equity, s.had);
  const isMore = by > 0;
  const kinds = [play, other].map((i) => optionClass(real.options[i]));
  const up = direction * (STAKE[kinds[0]] - STAKE[kinds[1]]);
  if (Math.abs(by) < HANDS_APART || up === 0 || isMore !== up > 0 || isMore !== isBetter(pair)) return null;

  const isAboutPrice = s.facing && kinds.includes('fold') && kinds.includes('passive');
  /** The number is on the side of the price that speaks for the play. */
  const speaks = (share: number): boolean => (kinds[0] === 'passive' ? points(share, s.need) >= 0 : points(share, s.need) < 0);
  const settlesIt = isAboutPrice && speaks(real.equity) && !speaks(s.had);
  if (Math.abs(by) < PLAIN && !settlesIt && !isMostlyChance(c, pair)) return null;
  const likes = playsLike(real) ?? real.equity;
  const isLater = isAboutPrice && !speaks(real.equity) && speaks(likes) && isPlausible(likes, real.equity) && points(likes, s.likes) > 0 === isMore;

  const habit = (isMore ? weakRange : strongRange)(c, by);
  const figures = (where: string): string => {
    // Enough on paper, but not once the rest of the hand is played: then that is the number to compare.
    if (isLater) return `this hand plays like ${percent(likes)}${where}, not ${percent(s.likes)}, and you needed ${percent(s.need)}`;
    const price = isAboutPrice && speaks(real.equity) ? `, and needed ${percent(s.need)}` : '';
    return `you had ${percent(real.equity)}${where}, not ${percent(s.had)}${price}`;
  };
  if (habit) return { about: 'hands', isMore, text: `${habit}: ${figures(s.solo ? ' against them' : ' here')}` };
  const text = s.solo ? figures(` against the hands ${named(players)} can really have here`) : `with ${named(players)} in the hand ${figures('')}`;
  return { about: 'hands', isMore, text };
}

/* ------------------------------------------------------------------ */
/* Results                                                             */
/* ------------------------------------------------------------------ */

/** What happens after a check or a call that makes it worth more, or less, than the win chance says. */
function laterHabit(c: Comparison, { usual, now }: Pair): string | null {
  const { s, real, players } = c;
  const isGood = isBetter({ usual, now });
  // Whoever is good enough to be paid wants them to bet. Whoever is not would rather see the next card for nothing.
  const isStrong = real.equity >= 0.5;
  if (s.facing) {
    if (!isGood || !hasMoreStreets(s)) return null;
    const payers = isDraw(s) ? players.filter(({ style }) => style === 'station') : [];
    if (payers.length > 0) return say(payers, '*keeps paying once you hit');
    const bettors = isStrong && !isMostlyChance(c, { usual, now }) ? those(players, EAGER) : [];
    return bettors.length > 0 ? say(bettors, '*keeps betting after you call') : null;
  }
  if (isMostlyChance(c, { usual, now })) return null;
  const some = those(players, isGood === isStrong ? EAGER : PASSIVE);
  if (some.length > 0 && (hasMoreStreets(s) || s.facts.behind > 0)) {
    return phrase(c, some, isGood === isStrong ? ['*likes to bet when you check', 'rarely *lets a check go by'] : ['rarely *bets on their own']);
  }
  // Nobody can win more than the pot unless somebody else puts more in.
  const paysMore = now.ev > s.facts.pot && now.ev - real.equity * s.facts.pot > usual.ev - s.had * s.facts.pot;
  return isStrong && paysMore ? say(players, '*puts more money in after a check') : null;
}

/** -1, 0 or 1 for a play that loses, breaks even or earns, as far as a reader can see. */
const signOf = (s: Spot, { ev }: OptionFacts): number => (isVisible(s, Math.abs(ev)) ? Math.sign(ev) : 0);

/** "earns about 2 bb", "loses about 2 bb", "breaks even" */
export function comesTo(s: Spot, o: OptionFacts): string {
  const sign = signOf(s, o);
  if (sign === 0) return o.action.kind === 'check' ? 'earns nothing' : 'breaks even';
  return `${sign > 0 ? 'earns' : 'loses'} about ${average(s, Math.abs(o.ev))}`;
}

/** "checking earns about 2 bb against them, not 1.1 bb", "... instead of losing about 1 bb". Null where both look the same. */
export function results(c: Comparison, i: number, where: string): string | null {
  const { s } = c;
  const { usual, now } = pairOf(c, i);
  if (comesTo(s, now) === comesTo(s, usual)) return null;
  const amount = average(s, Math.abs(usual.ev));
  const sign = signOf(s, usual);
  const insteadOf = sign === 0 ? (usual.action.kind === 'check' ? 'nothing' : 'breaking even') : `${sign > 0 ? 'earning' : 'losing'} about ${amount}`;
  return `${doing(s, now)} ${comesTo(s, now)} ${where}${signOf(s, now) === sign ? `, not ${amount}` : ` instead of ${insteadOf}`}`;
}

/** What a play comes to with these players and with balanced ones. Always true, but only the last word where nothing says why. */
function result(c: Comparison, pair: Pair, i: number): Told | null {
  const { s, players } = c;
  const habit = optionClass(pair.now) === 'passive' ? laterHabit(c, pair) : null;
  const text = results(c, i, !habit ? `against ${named(players)}` : s.solo ? 'against them' : 'here');
  if (text === null) return null;
  return { about: habit ? 'later' : 'result', isMore: isBetter(pair), text: habit ? `${habit}: ${text}` : text };
}

/** Most of what a play has gained or lost is the win chance. */
function isMostlyChance({ s, real }: Comparison, { usual, now }: Pair): boolean {
  const byChance = (real.equity - s.had) * (s.facts.pot + s.facts.toCall);
  return Math.abs(byChance) >= MOSTLY * Math.abs(now.ev - usual.ev);
}

function tell(c: Comparison, i: number, direction: Direction): Told | null {
  const pair = pairOf(c, i);
  const kind = optionClass(pair.now);
  if (kind === 'fold') return null;
  return (kind === 'aggressive' ? betting(c, pair, i) : null) ?? hands(c, pair, direction) ?? result(c, pair, i);
}

/** A play that makes less than this of the difference is not what it is about. */
const PART = 0.2;

/**
 * The difference that speaks for the play the most, or with `direction` -1 the
 * one that speaks against it. Null where nothing changes in that direction.
 */
export function difference(c: Comparison, direction: Direction = 1): Difference | null {
  const shift = (i: number): Cents => pairOf(c, i).now.ev - pairOf(c, i).usual.ev;
  const pushes = [
    { on: c.play, push: direction * shift(c.play) },
    { on: c.other, push: -direction * shift(c.other) },
  ].filter(({ push }) => push > 0);
  const all = pushes.reduce((sum, { push }) => sum + push, 0);
  const found = pushes
    .sort((a, b) => b.push - a.push)
    .flatMap(({ on, push }) => {
      const told = tell(c, on, direction);
      return told ? [{ ...told, on, push }] : [];
    });
  // What they do says more than what it comes to.
  return found.find(({ about, push }) => about !== 'result' && push >= PART * all) ?? found[0] ?? null;
}
