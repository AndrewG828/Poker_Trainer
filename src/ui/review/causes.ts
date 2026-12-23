/** The numbers behind the advice against these players: first those that the words name, so that picture and text speak of the same thing. */
import type { DecisionFacts } from '@/brain/types';
import { foldsAreKnown, optionClass, withSoundCalls } from '@/coach/facts';
import { playsLike } from '@/coach/price';
import { asTheyPlay } from '@/coach/reads';
import type { ActionClass, ReviewedDecision } from '@/coach/types';
import { percent } from '@/coach/words';
import type { Cents } from '@/poker/types';
import { isChanceKnown } from './Chances';
import type { Play } from './plays';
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
export type Cause = Shares & ({ readonly what: 'folds' | 'called'; readonly bet: Play } | { readonly what: 'chance' | 'likes' });

/** In whole points, as they are printed. */
const change = ({ was, is }: Shares): number => Math.abs(Math.round(100 * is) - Math.round(100 * was));

/** From this many points on, a second difference is worth its place. */
const PLAIN = 5;

/** How much these players do for the advice here: they make the best play better, or another one worse. */
const push = ({ play, ev, best }: RealPlay): Cents => (best ? ev - play.ev : play.ev - ev);

/**
 * What the advice compares: the play that earns most, the hero's, and the one of
 * balanced play. Where all three are the same, the best one of another kind stands
 * against it, or of another size where there is none.
 */
function comparedOf({ options, toCall }: DecisionFacts, plays: readonly RealPlay[]): readonly RealPlay[] {
  const compared = plays.filter(({ play, best }) => best || play.mine || play.best);
  if (compared.length !== 1) return compared;
  const kindOf = ({ play }: RealPlay): ActionClass => optionClass(options[play.index]);
  const others = plays.filter((p) => p !== compared[0] && (!p.play.quiet || toCall > 0)).sort((a, b) => b.ev - a.ev);
  const rival = others.find((p) => kindOf(p) !== kindOf(compared[0])) ?? others.at(0);
  return rival ? [...compared, rival] : compared;
}

function aboutBet(facts: DecisionFacts, real: DecisionFacts, bet: Play): readonly Cause[] {
  const [usual, now] = [facts, real].map(({ options }) => options[bet.index].response);
  if (!usual || !now) return [];
  const called: Cause = { what: 'called', bet, was: usual.equityWhenCalled, is: now.equityWhenCalled };
  return foldsAreKnown(facts) ? [{ what: 'folds', bet, was: usual.fold, is: now.fold }, called] : [called];
}

function aboutHand(facts: DecisionFacts, real: DecisionFacts): readonly Cause[] {
  if (!isChanceKnown(facts)) return [];
  const [was, is] = [facts, real].map(playsLike);
  const chance: Cause = { what: 'chance', was: facts.equity, is: real.equity };
  return was === null || is === null ? [chance] : [chance, { what: 'likes', was, is }];
}

/** How many of the two numbers the words name: the one of these players, and mostly the one of balanced play beside it. */
function namedIn(words: string): (shares: Shares) => number {
  const said: readonly string[] = words.match(/(under |over )?\d+%(?!-)/g) ?? [];
  const has = (share: number): boolean => said.includes(percent(share));
  return ({ was, is }) => (has(is) ? 1 + Number(has(was)) : 0);
}

/** What the words name and else the largest difference, and a second one if it is plain to see. */
export function causesOf(decision: ReviewedDecision, plays: readonly RealPlay[]): readonly Cause[] {
  const { text, verdict, reads: note } = decision;
  const facts = withSoundCalls(decision.facts); // as in the coach's texts
  const real = asTheyPlay(facts);
  if (!note || !real) return [];
  // A good read has its reason in the text of the decision.
  const named = namedIn(`${verdict.read ? text.body : ''} ${note.body}`);

  // The words may be about any bet. If they name none, it is the one that speaks for the advice the most.
  const bets = [...comparedOf(facts, plays)].sort((a, b) => push(b) - push(a)).map(({ play }) => aboutBet(facts, real, play));
  const isNamed = (causes: readonly Cause[]): boolean => causes.some((cause) => named(cause) === 2);
  const bet = [...bets, ...plays.map(({ play }) => aboutBet(facts, real, play))].find(isNamed) ?? bets.find((causes) => causes.length > 0) ?? [];
  // What a hand plays like is close to its win chance, so one of the two is enough: the one that the words speak of.
  const shares = aboutHand(facts, real);
  const share = shares.find((cause) => named(cause) === 2) ?? shares.at(0);

  const all = share ? [...bet, share] : bet;
  const [main, ...others] = [...all].sort((a, b) => named(b) - named(a) || change(b) - change(a));
  const second = others.find((cause) => change(cause) >= PLAIN);
  return all.filter((cause) => cause === main || cause === second);
}
