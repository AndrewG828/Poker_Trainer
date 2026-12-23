/**
 * From facts to words. The picker takes the first reason whose trigger holds in
 * the facts and whose advice agrees with the verdict, so a text can never argue
 * against the solver. The wording depends on the cards only: the same hand
 * always reads the same.
 */
import type { DecisionFacts } from '@/brain/types';
import { equityWhenCalled } from './conditions';
import { optionClass } from './facts';
import { average, isVisible, stakes } from './phrases';
import { firstPoints } from './points';
import { readSpot, type Spot } from './spot';
import { TEMPLATES, type Template, type Topic } from './templates';
import type { Explanation, Level, Verdict } from './types';
import { capital, type Units } from './words';

/** Forced or empty decisions. */
const NOTHING_TO_DECIDE: Explanation = {
  id: 'NO_CHOICE',
  headline: 'Nothing to decide',
  body: 'Only one thing makes sense here.',
  points: [],
  terms: [],
};

/** The reason holds here and argues for what the verdict says. */
export function applies(t: Template, s: Spot): boolean {
  // Whatever else is true: a hand that is worth more than the price is no fold.
  if (t.play === 'fold' && s.facing && s.facts.spot !== 'open' && s.likes > s.need) return false;
  const fits =
    s.mode === 'correct'
      ? t.fixes.includes(s.did) && (t.play === null || t.play === s.should)
      : t.praises && (t.play === null || t.play === s.did);
  return fits && t.when(s);
}

/** The last template always applies. */
const pick = (s: Spot): Template => TEMPLATES.find((t) => applies(t, s)) ?? TEMPLATES[TEMPLATES.length - 1];

/** FNV-1a over the cards, so that phrasing varies from hand to hand but never for the same one. */
function cardHash({ hole, board }: DecisionFacts): number {
  const cards = [...hole].sort((a, b) => a - b).concat(board);
  return cards.reduce((hash, card) => Math.imul(hash ^ (card + 1), 0x01000193) >>> 0, 0x811c9dc5);
}

/** The high bits mix better than the low ones. */
const choose = (texts: readonly string[], hash: number): string => texts[(hash >>> 12) % texts.length];

/** The sentences of a text. The point in "2.5" ends none. */
const sentences = (text: string): readonly string[] => text.split(/(?<=[.!?])\s+/);

/** "Only about under 1%" says it three times, "under 1%" is enough. So is "0%". */
const tidy = (sentence: string): string =>
  capital(sentence.replace(/\b(?:(?:only|about|just) )+(?=(?:under|over) \$?\d|0%)/gi, ''));

/** The verbs a review puts into the past, and how they read while the decision is still open. */
const PRESENT: readonly (readonly [past: RegExp, present: string])[] = [
  [/\b(call|price) needed\b/gi, '$1 needs'],
  [/\b(you|and|but) needed\b/gi, '$1 need'],
  [/\b(you|and|still) had\b/gi, '$1 have'],
  [/\b(it) cost\b/gi, '$1 costs'],
  [/\basked\b/g, 'asks'],
  [/\bwas\b/g, 'is'],
];

/** A hint gives the same reasons as a review, but about something that has not happened yet. */
const inTense = (text: string, { chosen }: DecisionFacts): string =>
  chosen < 0 ? PRESENT.reduce((now, [past, present]) => now.replace(past, present), text) : text;

/** Every way to give this reason. Texts that need two sentences for it leave out what was at stake. */
export const wordings = (template: Template, s: Spot): readonly string[] =>
  template.body(s).map((text) => inTense(sentences(text).slice(0, 2).map(tidy).join(' '), s.facts));

const pointsOf = (s: Spot, covered: readonly Topic[]): readonly string[] =>
  firstPoints(s, covered).map((point) => inTense(tidy(point), s.facts));

/**
 * Is it a play the hand does not suggest at first sight? A raise with a hand that
 * is neither strong nor ahead when called, a call with one too weak to stay in, a
 * fold with one strong enough, a check with one that could bet for value.
 */
function isSurprising(s: Spot): boolean {
  const { rank } = s.facts;
  if (s.did === 'aggressive') return rank > s.range.aggressive && equityWhenCalled(s) < 0.5;
  if (!s.facing) return rank <= s.range.aggressive && s.had >= 0.6;
  const looksPlayable = rank <= 1 - s.range.fold;
  return s.did === 'fold' ? looksPlayable : !looksPlayable;
}

/**
 * The one play that keeps the hand's value where most of the range does
 * something else: every other option costs at least 1 bb and 5% of the pot.
 */
function greatFind(s: Spot): number | null {
  const { facts, verdict, me } = s;
  if (s.mode !== 'praise' || verdict.grade !== 'best' || verdict.trivial || facts.tier !== 'solver') return null;
  const others = facts.options.filter((o) => o !== me);
  if (others.length === 0 || s.range[s.did] > 0.5 || !isSurprising(s)) return null;
  const margin = me.ev - Math.max(...others.map((o) => o.ev));
  return margin >= Math.max(facts.bb, 0.05 * facts.pot) ? margin : null;
}

/** The advice is to put in everything, and that is what balanced play mostly bets here. */
function isForEverything(s: Spot): boolean {
  const advised = s.mode === 'correct' ? s.best : s.me;
  return advised.allIn && optionClass(advised) === 'aggressive' && advised.freq > 0 && advised.freq >= s.hand.aggressive / 2;
}

/** "Strong hand: bet", "Good enough to raise", "Good hand to bluff with": everything up to the verb, and what follows it. */
const ENDS_WITH_A_BET = /^(.*(?:[:?]|\bto)) (?:keep betting|bet|bluff|open|raise|re-raise|squeeze)( with)?$/i;

/** To raise is only half of the advice where the raise is for all the chips. */
function headlineOf(template: Template, s: Spot): string {
  const headline = template.headline(s);
  if (template.play !== 'aggressive' || !isForEverything(s)) return headline;
  return headline.replace(ENDS_WITH_A_BET, (_, start: string, rest = '') => `${start} ${start.endsWith('?') ? 'Go' : 'go'} all-in${rest}`);
}

/** The reason of a template in one sentence, preferably from a wording that needs no more than that. */
function reasonAlone(template: Template, s: Spot, hash: number): string {
  const spot: Spot = { ...s, mode: 'advise' };
  const texts = template.body(spot).map((text) => sentences(text.replace(stakes(spot), '')));
  const short = texts.filter((parts) => parts.length === 1);
  return tidy(choose((short.length > 0 ? short : texts).map(([first]) => first), hash));
}

export function explain(facts: DecisionFacts, verdict: Verdict, level: Level, units: Units = 'bb'): Explanation {
  // Giving up for nothing is an error even where there was nothing else to think about.
  if (verdict.free && (facts.tier === 'none' || facts.options.length < 2)) return NOTHING_TO_DECIDE;
  const s = readSpot(facts, verdict, level, units);
  const hash = cardHash(facts);
  const template = pick(s);
  const find = greatFind(s);
  if (find !== null) {
    return {
      id: 'GREAT_FIND',
      headline: 'Great find',
      body: `${reasonAlone(template, s, hash)} Every other option gives up at least ${average(s, find)}.`,
      points: pointsOf(s, ['options', ...template.topics]),
      terms: template.terms,
    };
  }
  const body = choose(wordings(template, s), hash);
  // The comparison of the options would only repeat what the text says about one of them.
  const costs = [verdict.loss, ...facts.options.map((o) => s.best.ev - o.ev)].filter((cost) => isVisible(s, cost));
  const saysTheCost = costs.some((cost) => body.includes(`about ${average(s, cost)}`));
  return {
    id: s.mode === 'correct' ? template.id : (template.goodId ?? template.id),
    headline: headlineOf(template, s),
    body,
    points: pointsOf(s, saysTheCost ? [...template.topics, 'options'] : template.topics),
    terms: template.terms,
  };
}

/** Every number a text prints. Hands ("A5s", "K8") and words like "3-bet" are names, not numbers. */
export const numbersIn = (text: string): number[] =>
  [...text.matchAll(/(?<![A-Za-z0-9.])\d[\d,]*(?:\.\d+)?(?!-bet|[A-Za-z0-9])/g)].map(([digits]) =>
    Number(digits.replaceAll(',', '')),
  );
