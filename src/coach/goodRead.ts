/** The words for a decision that balanced play calls an error and the players at the table make right. */
import type { OptionFacts } from '@/brain/types';
import { betAt, difference, isBehind, realGain, type Comparison, type Difference } from './differences';
import { highestEv, isInRange, ofClass, optionClass, played } from './facts';
import { named, playersOf } from './people';
import { average, betWord, chips, doing, isVisible } from './phrases';
import { firstPoints } from './points';
import { evenHeadline } from './readHeadline';
import { asTheyPlay } from './reads';
import { readSpot, type Spot } from './spot';
import type { ActionClass, Explanation, ReviewedDecision, TermKey } from './types';

const KINDS: readonly ActionClass[] = ['fold', 'passive', 'aggressive'];

/** What explains the number that makes the difference. */
const TERMS: Readonly<Record<Difference['about'], TermKey>> = {
  folds: 'fold-equity',
  calls: 'value-bet',
  hands: 'pot-odds',
  later: 'ev',
  result: 'ev',
};

/** What balanced play mostly does instead, as an index into the options: the best of that kind. */
export function usualPlay({ facts, best, hand, did }: Spot): number {
  if (optionClass(best) === did) return facts.options.indexOf(best);
  const mostly = KINDS.filter((kind) => kind !== did).reduce((top, kind) => (hand[kind] > hand[top] ? kind : top));
  const kind = isInRange(facts) ? mostly : optionClass(best);
  return facts.options.indexOf(highestEv(played(ofClass(facts.options, kind))) ?? best);
}

/** "calls", "bets", or "bets 3.8 bb" where the hero only chose another size. */
function does(s: Spot, o: OptionFacts): string {
  const kind = optionClass(o);
  if (kind === 'fold') return 'folds';
  if (kind === 'passive') return s.facing ? 'calls' : 'checks';
  if (kind !== s.did) return `${betWord(s)}s`;
  if (o.allIn) return 'goes all-in';
  return `${betWord(s)}s ${o.action.kind === 'bet' ? '' : 'to '}${chips(s, o.action.to)}`;
}

/** "fold", "just call", "bet bigger" */
function name(s: Spot, usual: OptionFacts): string {
  const { action, allIn } = s.me;
  if (s.did === 'fold') return 'fold';
  if (s.did === 'passive') return !s.facing ? 'check' : optionClass(usual) === 'aggressive' ? 'just call' : 'call';
  if (allIn) return 'go all-in';
  if (optionClass(usual) !== 'aggressive') return betWord(s);
  return `${betWord(s)} ${action.to > usual.action.to ? 'bigger' : 'smaller'}`;
}

export const comparedWithUsual = (s: Spot): Comparison => ({
  s,
  real: asTheyPlay(s.facts) ?? s.facts,
  players: playersOf(s.facts),
  play: s.facts.options.indexOf(s.me),
  other: usualPlay(s),
});

export const earnsMore = (c: Comparison): boolean => isVisible(c.s, realGain(c));

type Judged = Pick<ReviewedDecision, 'facts' | 'verdict'>;

const isRead = (holds: (c: Comparison) => boolean) => ({ facts, verdict }: Judged): boolean =>
  verdict.read === true && holds(comparedWithUsual(readSpot(facts, verdict, 'standard')));

export const isGoodRead = isRead(earnsMore);
export const isDoubtfulRead = isRead(isBehind);

/** The play as the coach sees it: right here, for this reason, and what balanced play does instead. */
export function goodRead(s: Spot): Explanation {
  const c = comparedWithUsual(s);
  const usual = s.facts.options[c.other];
  const why = difference(c);
  // Where the size of the usual bet is named already, "that" is enough.
  const reason = optionClass(usual) === s.did ? why?.text.replace(betAt(c, c.other), 'that') : why?.text;
  const result = earnsMore(c) ? `worth about ${average(s, realGain(c))} more` : isBehind(c) ? 'no clear mistake' : 'about as good';
  const plain = `against ${named(c.players)} ${doing(s, s.me)} is ${result}`;
  return {
    id: 'GOOD_READ',
    headline: earnsMore(c) ? `Good read: ${name(s, usual)}` : evenHeadline(c),
    body: `Balanced play ${does(s, usual)} here, but ${reason ?? plain}.`,
    // All other observations are about balanced opponents.
    points: firstPoints(s, ['price', 'folds', 'options', 'range', 'makeup', 'blockers', 'next', 'rank']),
    terms: ['exploit', 'gto', ...(why ? [TERMS[why.about]] : [])],
  };
}
