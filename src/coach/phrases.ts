/** Building blocks for sentences about one decision. */
import type { OptionFacts, SpotKind } from '@/brain/types';
import type { Position } from '@/poker/types';
import { isPlausible } from './price';
import { callPrice, potShare, type Spot } from './spot';
import type { ActionClass, Level } from './types';
import {
  amount,
  at,
  average as averageAmount,
  betOfSize,
  capital,
  counted,
  from,
  handName,
  inSimpleWords,
  isPair,
  madeName,
  percent,
  sizeNoun,
} from './words';

/** Chips that were paid or lie somewhere, in the player's units: "6.6 bb", "$13.20" */
export const chips = (s: Spot, cents: number): string => amount(cents, s.facts.bb, s.units);
/** What something is worth on average. "About" belongs in front of it. */
export const average = (s: Spot, cents: number): string => averageAmount(cents, s.facts.bb, s.units);

/** False for amounts that would print as "0 bb". */
export const isVisible = (s: Spot, cents: number): boolean => cents >= 0.05 * s.facts.bb;

/* ------------------------------------------------------------------ */
/* People                                                              */
/* ------------------------------------------------------------------ */

export const rivalName = (s: Spot): string => s.rival?.name ?? 'your opponents';
/** "Kit's hands", "their hands" */
export const theirHands = (s: Spot): string => (s.solo ? `${rivalName(s)}'s hands` : 'their hands');
/** "Kit folds", "everyone folds" */
export const folds = (s: Spot): string => (s.solo ? `${rivalName(s)} folds` : 'everyone folds');

/** "Kit calls", or "Kit calls or raises" where raises are a real part of it. */
export function staysIn(s: Spot): string {
  const verb = (s.bet?.response?.raise ?? 0) >= 0.03 ? 'calls or raises' : 'calls';
  return `${s.solo ? rivalName(s) : 'someone'} ${verb}`;
}

const BETS: Partial<Record<SpotKind, string>> = {
  'vs-bet': 'bets',
  'vs-raise': 'raises',
  'vs-open': 'raises',
  squeeze: 'raises',
  'vs-3bet': 're-raises',
  'vs-4bet': 're-raises',
  'vs-5bet': 're-raises',
};

/** What the opponent did, for "Kit bets" and for "Kit's bets". */
export const move = (s: Spot): string => BETS[s.facts.spot] ?? 'plays';

/** "against the hands Kit bets here", "against three opponents", "against a random hand" */
export function against(s: Spot): string {
  // Whoever has not acted yet can still hold anything.
  if (s.facts.spot === 'open') return s.solo ? 'against a random hand' : `against ${counted(s.facts.opponents, 'random hand')}`;
  if (s.duel) return `against the hands ${rivalName(s)} ${move(s)} here`;
  if (s.facts.street > 0) return `against ${counted(s.facts.opponents, 'opponent')}`;
  const isOne = s.facts.spot === 'vs-limp' && s.facts.opponents - s.facts.behind === 1;
  return isOne ? 'against the player already in' : 'against the players already in';
}

/* ------------------------------------------------------------------ */
/* Seats                                                               */
/* ------------------------------------------------------------------ */

/** The seats whose names a beginner does not know yet, in words that say what matters about them. */
const PLAIN_SEATS: Partial<Record<Position, string>> = {
  UTG: 'an early seat',
  '+1': 'an early seat',
  LJ: 'an early seat',
  HJ: 'a middle seat',
  CO: 'a late seat',
};

const isPlain = (s: Spot, position: Position): boolean => s.level === 'beginner' && position in PLAIN_SEATS;

/** Where the hero sits: "from the cutoff", or "from this seat" for a beginner */
export const fromHere = (s: Spot): string => (isPlain(s, s.facts.position) ? 'from this seat' : from(s.facts.position));
export const here = (s: Spot): string => (isPlain(s, s.facts.position) ? 'in this seat' : at(s.facts.position));

/** Where somebody else sits: "from the cutoff", or "from a late seat" for a beginner */
export const fromThere = (s: Spot, position: Position): string =>
  isPlain(s, position) ? `from ${PLAIN_SEATS[position]}` : from(position);

/* ------------------------------------------------------------------ */
/* Cards                                                               */
/* ------------------------------------------------------------------ */

/** The starting hand: "pocket queens", "ace-king suited". */
export const hand = (s: Spot): string => handName(s.facts.hole);
/** What it makes on the board: "top pair", "a flush draw". */
export function made(s: Spot): string {
  const name = madeName(s.facts.hole, s.facts.board);
  return s.level === 'beginner' ? inSimpleWords(name) : name;
}
/** The verb that fits the starting hand: "pocket queens win", "ace-king suited wins". */
export const verb = (s: Spot, one: string, several: string): string => (isPair(s.facts.hole) ? several : one);

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

/** "folding", "just calling", "betting 6.6 bb", "going all-in" */
export function doing(s: Spot, o: OptionFacts): string {
  const { kind, to } = o.action;
  switch (kind) {
    case 'fold':
      return 'folding';
    case 'check':
      return 'checking';
    case 'call':
      return s.facts.spot === 'open' ? 'just calling' : 'calling';
    case 'bet':
      return o.allIn ? 'going all-in' : `betting ${chips(s, to)}`;
    case 'raise':
      return o.allIn ? 'going all-in' : `raising to ${chips(s, to)}`;
  }
}

/** The kind of play without its size: "folding", "calling", "betting" */
export function playing(s: Spot, kind: ActionClass): string {
  if (kind === 'fold') return 'folding';
  if (kind === 'passive') return s.facing ? 'calling' : 'checking';
  return s.facing || s.facts.street === 0 ? 'raising' : 'betting';
}

/** "a half-pot bet", "a raise to 18 bb", "an all-in" */
export function theBet(s: Spot, o: OptionFacts | null): string {
  if (!o) return 'a bet';
  if (o.allIn) return 'an all-in';
  return o.action.kind === 'bet' ? betOfSize(potShare(s.facts, o)) : `a raise to ${chips(s, o.action.to)}`;
}

/** Only the size: "three quarters of the pot", "18 bb", "all-in" */
export function sizeOf(s: Spot, o: OptionFacts): string {
  if (o.allIn) return 'all-in';
  return o.action.kind === 'bet' ? sizeNoun(potShare(s.facts, o)) : chips(s, o.action.to);
}

/* ------------------------------------------------------------------ */
/* Figures                                                             */
/* ------------------------------------------------------------------ */

export const winsWhenCalled = (s: Spot): string => percent(s.folds?.equityWhenCalled ?? 0);
export const foldsGot = (s: Spot): string => percent(s.folds?.folds ?? 0);
export const foldsNeeded = (s: Spot): string => percent(s.folds?.needed ?? 0);
export const staysInShare = (s: Spot): string => percent(1 - (s.folds?.folds ?? 0));

/**
 * "Kit bet half the pot, so you needed 25%". The size alone sets the price only
 * if nobody called in between and the hero can pay all of it.
 */
export function priceSentence(s: Spot): string {
  const { facts, need } = s;
  const isWholePrice = percent(callPrice(facts.betFaced)) === percent(need);
  if (facts.spot === 'vs-bet' && s.rival && isWholePrice) {
    return `${s.rival.name} ${facts.chosen < 0 ? 'bets' : 'bet'} ${sizeNoun(facts.betFaced)}, so you needed ${percent(need)}`;
  }
  return `it cost ${chips(s, facts.toCall)} to win ${chips(s, facts.pot)}, so you needed ${percent(need)}`;
}

/** The rest of the hand takes away a clear part of the win chance. */
export const losesValue = (s: Spot): boolean => s.likes < s.had - 0.05 && isPlausible(s.likes, s.had);

/** Later bets take away so much that the figure itself is not to be trusted, only its direction. */
const losesMost = (s: Spot): boolean => s.likes < s.had - 0.05 && !isPlausible(s.likes, s.had) && s.leftAfterCall > 0;

/** Win chance now, and what is left of it over the rest of the hand if that is clearly different. */
export function hadText(s: Spot, had = percent(s.had)): string {
  if (losesValue(s)) return `${had}, which plays like ${percent(s.likes)}`;
  return losesMost(s) ? `${had}, most of which later bets would take away` : had;
}

/* ------------------------------------------------------------------ */
/* Putting sentences together                                          */
/* ------------------------------------------------------------------ */

/**
 * The first sentence of a text. Praise comes in front of a fine decision
 * ("Good fold: you needed ..."), nothing in front of a correction or a hint.
 */
export function lead(s: Spot, praise: string, sentence: string): string {
  if (s.mode !== 'praise') return capital(sentence);
  const startsWithName = (s.rival !== null && sentence.startsWith(s.rival.name)) || /^[A-Z]{2}/.test(sentence);
  return `${praise}: ${startsWithName ? sentence : sentence.charAt(0).toLowerCase() + sentence.slice(1)}`;
}

/**
 * What was at stake, as a closing sentence with a space in front: the cost of
 * an error, the margin of a fine decision, nothing where it is too small to say.
 */
export function stakes(s: Spot): string {
  const { verdict, did, should, gain, alternative } = s;
  if (s.mode !== 'correct') {
    if (!alternative || gain <= s.tolerance || !isVisible(s, gain)) return '';
    return ` ${capital(doing(s, s.me))} is worth about ${average(s, gain)} more than ${doing(s, alternative)}.`;
  }
  if (!isVisible(s, verdict.loss) || did === should) return '';
  const loss = average(s, verdict.loss);
  if (did === 'fold') {
    return should === 'passive' ? ` Folding gives up about ${loss}.` : ` ${capital(doing(s, s.best))} is worth about ${loss} more.`;
  }
  if (should === 'fold') return ` Folding saves about ${loss}.`;
  const quiet = s.facing ? 'Just calling' : 'Checking';
  return did === 'passive' ? ` ${quiet} gives up about ${loss}.` : ` ${quiet} is better by about ${loss}.`;
}

type Texts = readonly string[];

/** Different words per level. A level without its own words gets the standard ones. */
export const byLevel = (s: Spot, texts: { readonly standard: Texts } & Partial<Record<Level, Texts>>): Texts =>
  texts[s.level] ?? texts.standard;
