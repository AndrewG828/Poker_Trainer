/** The numbers behind the advice against these players: first those that the words name, so that picture and text speak of the same thing. */
import type { DecisionFacts } from '@/brain/types';
import { foldsAreKnown, optionClass, withSoundCalls } from '@/coach/facts';
import { playsLike, priceBar } from '@/coach/price';
import { asTheyPlay } from '@/coach/reads';
import type { ActionClass, ReviewedDecision } from '@/coach/types';
import { percent } from '@/coach/words';
import type { Cents } from '@/poker/types';
import { isChanceKnown } from './Chances';
import type { Play } from './plays';
import { realPlays } from './reads';
import type { RealPlay } from './reads';

interface Shares {
  /** In balanced play, and against these players. */
  readonly was: number;
  readonly is: number;
}

/**
 * Something that is different against these players: how often they fold to a bet
 * and what the hero wins when they call it, or what the hero wins against all
 * they can hold, and what that comes to once the later streets are played.
 */
export type Cause = AboutBet | AboutHand;
type AboutBet = Shares & { readonly what: 'folds' | 'called'; readonly bet: Play };
type AboutHand = Shares & { readonly what: 'chance' | 'likes' };

/** In whole points, as they are printed. */
const change = ({ was, is }: Shares): number => Math.abs(Math.round(100 * is) - Math.round(100 * was));

/** From this many points on, a difference is worth a line although the words do not name it. */
const PLAIN = 5;
const isPlain = (shares: Shares): boolean => change(shares) >= PLAIN;

/** What earns most, what the hero did, and what balanced play does. The advice compares these. */
const isInQuestion = ({ play, best }: RealPlay): boolean => best || play.mine || play.best;

/** How much less a play earns against these players. */
const loss = ({ play, ev }: RealPlay): Cents => play.ev - ev;

/** Does the win chance go the way of the advice: up or down with the value of this play or, where the advice is to fold, with that of the call? */
function isInLine({ was, is }: Shares, { options }: DecisionFacts, plays: readonly RealPlay[]): boolean {
  const measured = plays.find(({ play, best }) => best && !play.quiet) ?? plays.find(({ play }) => optionClass(options[play.index]) === 'passive');
  return measured !== undefined && Math.sign(is - was) === -Math.sign(loss(measured));
}

/** What stands against a play on which everybody agrees: the best one of another kind, or of another size where there is none. */
function rivalOf({ options, toCall }: DecisionFacts, plays: readonly RealPlay[]): readonly RealPlay[] {
  const agreed = plays.filter(isInQuestion);
  if (agreed.length !== 1) return [];
  const kindOf = ({ play }: RealPlay): ActionClass => optionClass(options[play.index]);
  const others = plays.filter((p) => p !== agreed[0] && (!p.play.quiet || toCall > 0)).sort((a, b) => b.ev - a.ev);
  const isOther = (p: RealPlay): boolean => kindOf(p) !== kindOf(agreed[0]);
  return (others.some(isOther) ? others.filter(isOther) : others).slice(0, 1);
}

function aboutBet(facts: DecisionFacts, real: DecisionFacts, bet: Play): readonly AboutBet[] {
  const [usual, now] = [facts, real].map(({ options }) => options[bet.index].response);
  if (!usual || !now) return [];
  const called: AboutBet = { what: 'called', bet, was: usual.equityWhenCalled, is: now.equityWhenCalled };
  return foldsAreKnown(facts) ? [{ what: 'folds', bet, was: usual.fold, is: now.fold }, called] : [called];
}

function aboutHand(facts: DecisionFacts, real: DecisionFacts): readonly AboutHand[] {
  if (!isChanceKnown(facts)) return [];
  const [was, is] = [facts, real].map(playsLike);
  const chance: AboutHand = { what: 'chance', was: facts.equity, is: real.equity };
  return was === null || is === null ? [chance] : [chance, { what: 'likes', was, is }];
}

/** How many of the two numbers the words name: the one of these players, and mostly the one of balanced play beside it. */
function namedIn({ text, verdict, reads }: ReviewedDecision): (shares: Shares) => number {
  // A good read has its reason in the text of the decision.
  const words = `${verdict.read ? text.body : ''} ${reads?.body ?? ''}`;
  const said: readonly string[] = words.match(/(under |over )?\d+%(?!-)/g) ?? [];
  const has = (share: number): boolean => said.includes(percent(share));
  return ({ was, is }) => (has(is) ? 1 + Number(has(was)) : 0);
}

/** What the words name and else the largest difference, and a second one if it is plain to see. */
export function causesOf(decision: ReviewedDecision, plays: readonly RealPlay[]): readonly Cause[] {
  const facts = withSoundCalls(decision.facts); // as in the coach's texts
  const real = asTheyPlay(facts);
  if (!decision.reads || !real) return [];
  const named = namedIn(decision);
  const isTold = (cause: Cause): boolean => named(cause) === 2;

  const about = (bets: readonly RealPlay[]): readonly (readonly AboutBet[])[] =>
    bets.map(({ play }) => aboutBet(facts, real, play)).filter((causes) => causes.length > 0);
  // The advice first, then what these players make worse.
  const inQuestion = plays.filter(isInQuestion).sort((a, b) => Number(b.best) - Number(a.best) || loss(b) - loss(a));
  // The words may be about any bet. If they name none, it is the first one in question.
  const bet =
    about([...inQuestion, ...plays]).find((causes) => causes.some(isTold)) ??
    about(inQuestion).at(0) ??
    about(rivalOf(facts, plays)).flat().filter(isPlain);
  // What a hand plays like is close to its win chance, so one of the two is enough: the one that the words speak of.
  // Without a word about it, a win chance that goes against the advice would only puzzle.
  const shares = aboutHand(facts, real);
  const share = shares.find(isTold) ?? shares.slice(0, 1).find((chance) => isInLine(chance, facts, plays));

  const all = share ? [...bet, share] : bet;
  const shown = [...all]
    .sort((a, b) => named(b) - named(a) || change(b) - change(a))
    .filter((cause, i) => isPlain(cause) || (i === 0 && named(cause) > 0))
    .slice(0, 2);
  // Where nothing changes, the folds to the bet in question say so.
  return shown.length > 0 ? all.filter((cause) => shown.includes(cause)) : bet.filter(({ what }) => what === 'folds');
}

/**
 * The decision with the numbers that hold against these players, in its facts and
 * in its price. Where the words are about a bet, it is the price of that bet.
 */
export function asPlayed(decision: ReviewedDecision, plays: readonly Play[]): ReviewedDecision {
  const facts = asTheyPlay(decision.facts);
  if (!facts) return decision;
  const named = namedIn(decision);
  const told = causesOf(decision, realPlays(decision, plays) ?? []).find((cause): cause is AboutBet => 'bet' in cause && named(cause) === 2);
  // As if this bet had been made.
  return { ...decision, facts, price: priceBar(told ? { ...facts, chosen: told.bet.index } : facts) };
}
