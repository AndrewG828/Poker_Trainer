/** Further true observations about a decision, for the full review. */
import type { RangeClass } from '@/brain/types';
import { airShare, hasMoreStreets, isWorthThePot } from './conditions';
import { foldsAreKnown, trust } from './facts';
import { certainGap, IN_MIX } from './grade';
import { average, chance, doing, isVisible, made, opponent, rivalName, theBet, toBeatCalling, topShare } from './phrases';
import { isPlausible } from './price';
import type { Spot } from './spot';
import type { Topic } from './templates';
import { capital, count, counted, countedFirst, isOnePair, listed, percent, potsOf, sizeNoun, withArticle } from './words';

const MAX_POINTS = 4;

const STRONG: ReadonlySet<RangeClass> = new Set<RangeClass>([
  'straight-flush',
  'quads',
  'full-house',
  'flush',
  'straight',
  'set',
  'trips',
  'two-pair',
]);
const PAIRS: ReadonlySet<RangeClass> = new Set<RangeClass>(['overpair', 'top-pair', 'middle-pair', 'weak-pair']);
const DRAWS: ReadonlySet<RangeClass> = new Set<RangeClass>(['flush-draw', 'straight-draw']);

/** "Kit's", "your opponents'" */
const their = (s: Spot): string => (s.rival ? `${opponent(s)}'s` : "your opponents'");

/** What the rest of the hand does to the win chance, for the end of a sentence. Null where nothing can be said. */
function rest(s: Spot): string | null {
  if (!isPlausible(s.likes, s.had) || percent(s.likes) === percent(s.had)) return null;
  const likes = `about ${percent(s.likes)}`;
  if (hasMoreStreets(s)) {
    return s.likes < s.had
      ? `with later streets in mind it is worth ${likes}`
      : `what it wins on later streets lifts that to ${likes}`;
  }
  return s.facts.behind > 0 ? `with players still to act it is worth ${likes}` : null;
}

function price(s: Spot): string | null {
  if (!s.facing || s.facts.spot === 'open') return null;
  const point = `The call needed ${percent(s.need)}, and this hand has ${chance(s)}`;
  // A win chance on the other side of the price than the advice needs the reason for it, or nobody would believe the advice.
  const agrees = (s.had >= s.need) === (s.likes >= s.need);
  // What follows is worth a word where it decides the question, takes something away or closes most of the gap.
  const closesIn = s.had < s.need && s.likes >= s.had + 0.1;
  if (agrees && s.likes >= s.had - 0.05 && !closesIn) return `${point}.`;
  const more = rest(s);
  if (more) return `${point}; ${more}.`;
  return agrees ? `${point}.` : null;
}

function folds(s: Spot): string | null {
  if (!s.bet || !s.folds || !foldsAreKnown(s.facts)) return null;
  if (isWorthThePot(s)) {
    // Only a strong hand can be worth all that is in the middle.
    if (s.had < 0.6) return null;
    const quiet = s.facing ? 'Calling' : 'Checking';
    return isVisible(s, (s.quietShare - 1) * s.facts.pot)
      ? `${quiet} is already worth more than the pot here, so a fold is the last thing you want.`
      : `${quiet} is already worth nearly the whole pot here, so there is hardly anything to gain from folds.`;
  }
  if (s.folds.needed >= 1) return null;
  const bet = capital(theBet(s, s.bet));
  const wins = `this hand wins ${percent(s.folds.equityWhenCalled)} when called`;
  return s.folds.needed === 0
    ? `${bet} needs no folds at all: ${wins}.`
    : `${bet} needs ${percent(s.folds.needed)} folds${toBeatCalling(s)} and gets ${percent(s.folds.folds)}; ${wins}.`;
}

/** What the closest alternatives are worth. */
function options(s: Spot): string | null {
  const worse = s.facts.options
    .filter((o) => (s.best.ev - o.ev) / s.facts.bb > certainGap(s.facts, s.best, o))
    .sort((a, b) => b.ev - a.ev)
    .slice(0, 2);
  if (worse.length === 0) return null;
  const gaps = worse.map((o) => `${doing(s, o)} is worth about ${average(s, s.best.ev - o.ev)} less`);
  return `Compared with ${doing(s, s.best)}, ${gaps.join(' and ')}.`;
}

/** A share for the words "of them": "none" instead of "0%". */
function part(share: number): string {
  const text = percent(share);
  return text === '0%' ? 'none' : text;
}

function range(s: Spot): string | null {
  const { nuts, rangeEquity, street } = s.facts;
  if (street === 0) return null;
  // With several opponents the facts only know how strong one of them is.
  const than = s.solo ? `, against ${part(nuts.villain)} of ${their(s)}` : '';
  const strong = part(nuts.hero);
  return s.level === 'beginner'
    ? `All the hands you could have here win ${percent(rangeEquity)} on average, and ${strong} of them are big favourites${than}.`
    : `Your whole range wins ${percent(rangeEquity)} here, and ${strong} of it is a big favourite${than}.`;
}

function makeup(s: Spot): string | null {
  const { rival } = s;
  if (!rival) return null;
  if (s.facts.street === 0) {
    return s.facing && s.facts.spot !== 'open'
      ? `${capital(opponent(s))} plays about ${percent(rival.width)} of all hands this way.`
      : null;
  }
  if (rival.classes.length === 0) return null;
  const share = (keys: ReadonlySet<RangeClass>): number =>
    rival.classes.reduce((sum, c) => sum + (keys.has(c.key) ? c.share : 0), 0);
  const [strong, pairs, draws] = [STRONG, PAIRS, DRAWS].map(share);
  const parts = [
    { share: strong, name: 'two pair or better' },
    { share: pairs, name: 'one pair' },
    { share: draws, name: draws === 1 ? 'a draw' : 'draws' },
    { share: Math.max(0, 1 - strong - pairs - draws), name: 'nothing' },
  ].filter((part) => part.share >= 0.005);
  return `${capital(their(s))} hands here: ${listed(parts.map((part) => `${percent(part.share)} ${part.name}`))}.`;
}

function blockers(s: Spot): string | null {
  const { value, bluffs } = s.facts.blockers;
  if (!s.rival || s.facts.spot === 'open' || Math.max(value, bluffs) < 0.05) return null;
  // With a hand this strong neither a bluff nor a close call is the question.
  if (s.had >= 0.7) return null;
  // After the flop a part of the range has to exist before it matters that it gets smaller.
  if (s.facts.street > 0 && airShare(s.rival) < 0.05 && bluffs > value) return null;
  // Blockers tip the scales where both plays are possible. Next to clear advice for the other side they only confuse.
  const active = s.hand.aggressive + (s.facing ? s.hand.passive : 0);
  if ((value >= bluffs ? active : 1 - active) < IN_MIX) return null;
  const [part, effect] = value >= bluffs ? ['strong', 'helps'] : ['weak', 'speaks against'];
  return s.level === 'expert'
    ? `Your cards block ${percent(Math.max(value, bluffs))} more of ${their(s)} ${part} hands than of the others, which ${effect} bluffs and close calls.`
    : `You hold cards that ${their(s)} ${part} hands need, which makes those less likely and ${effect} bluffs and close calls.`;
}

/** What the seat means by definition. How much it is worth to this very hand is not measured. */
function position(s: Spot): string | null {
  if (s.facts.street === 3 || s.leftAfterCall <= 0) return null;
  if (s.facts.inPosition) {
    return `You act last on every later street, so you see what ${s.solo ? `${rivalName(s)} does` : 'the others do'} before you decide.`;
  }
  return s.solo
    ? `You act first on every later street, so ${rivalName(s)} sees your move before deciding.`
    : 'You do not have the last word on later streets, so somebody sees your move before deciding.';
}

/** "half the pot", "as much as the pot", "1.7 times the pot", "twice the pot" */
function inPots(pots: number): string {
  if (Math.abs(pots - 1) <= 0.06) return 'as much as the pot';
  return pots < 1 || pots >= 1.95 ? sizeNoun(pots) : potsOf(pots);
}

function stack(s: Spot): string | null {
  const { pot, street, toCall } = s.facts;
  if (street === 0 || street === 3 || s.leftAfterCall <= 0) return null;
  const pots = s.leftAfterCall / (pot + toCall);
  const after = s.facing ? ' after a call' : '';
  if (pots <= 2) return `Only ${inPots(pots)} is behind${after}: one more bet, and you are playing for everything.`;
  return pots >= 6 && s.holding !== null && isOnePair(s.holding.made)
    ? `With ${count(Math.round(pots))} times the pot behind${after}, ${made(s)} rarely wants to play for everything.`
    : null;
}

function next(s: Spot): string | null {
  const { next: card } = s.facts;
  if (!card) return null;
  if (s.ahead >= 0.5) {
    return s.had >= 0.55 && card.danger >= 0.05
      ? `You are ahead now, but ${percent(card.danger)} of the time the next card lets a weaker hand get past you.`
      : null;
  }
  if (card.outs === 0) return null;
  return `${capital(countedFirst(card.outs, 'card'))} would put you ahead: ${withArticle(percent(card.hit))} chance on the next card.`;
}

function rank(s: Spot): string | null {
  if (s.facts.street === 0) return null;
  if (Math.abs(s.facts.rank - 0.5) < 0.1) return 'This hand is in the middle of what you can have here.';
  const isUpper = s.facts.rank < 0.5;
  const part = topShare(isUpper ? s.facts.rank : 1 - s.facts.rank);
  return `This hand is in the ${isUpper ? 'top' : 'bottom'} ${part} of what you can have here.`;
}

function tier(s: Spot): string | null {
  const level = trust(s.facts);
  if (level === 'solver') return null;
  if (level !== 'multiway') return 'These numbers come from a simplified model, so treat them as an estimate.';
  return s.solo
    ? 'This street began with more than two players, so these numbers are close, not exact.'
    : `With ${counted(s.facts.opponents + 1, 'player')} in the pot these numbers are close, not exact.`;
}

const POINTS: Readonly<Record<Topic, (s: Spot) => string | null>> = {
  price,
  folds,
  options,
  range,
  makeup,
  blockers,
  position,
  stack,
  next,
  rank,
  tier,
};

/** Most useful first. */
const FACING: readonly Topic[] = [
  'tier',
  'price',
  'makeup',
  'options',
  'next',
  'blockers',
  'folds',
  'rank',
  'position',
  'range',
  'stack',
];
const NOT_FACING: readonly Topic[] = [
  'tier',
  'folds',
  'options',
  'range',
  'makeup',
  'next',
  'blockers',
  'stack',
  'position',
  'rank',
];

/** Up to four points, without the topics the text has covered. */
export function firstPoints(s: Spot, covered: readonly Topic[]): readonly string[] {
  return (s.facing ? FACING : NOT_FACING)
    .filter((topic) => !covered.includes(topic))
    .flatMap((topic) => POINTS[topic](s) ?? [])
    .slice(0, MAX_POINTS);
}
