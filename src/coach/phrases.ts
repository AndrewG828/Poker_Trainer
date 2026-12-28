/** Building blocks for sentences about one decision. */
import type { OptionFacts, SpotKind } from '@/brain/types';
import { mixPercents } from '@/poker/percents';
import type { Position } from '@/poker/types';
import { byAggression, ofClass } from './facts';
import { chanceText, isPlausible, quietEv } from './price';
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
  givenUp,
  handName,
  inSimpleWords,
  isPair,
  madeName,
  percent,
  percentAs,
  sizeNoun,
} from './words';

/** Chips that were paid or lie somewhere, in the player's units: "6.6 bb", "$13.20" */
export const chips = (s: Spot, cents: number): string => amount(cents, s.facts.bb, s.units);
/** What something is worth on average. "About" belongs in front of it. */
export const average = (s: Spot, cents: number): string => averageAmount(cents, s.facts.bb, s.units);

/** For "in the top 8%". The best hand of all is in the top 1%, not in the top 0%. */
export const topShare = (rank: number): string => percent(Math.max(0.01, rank));

export const hardToTell = (s: Spot, gap: number, compared = 'the two'): string =>
  gap > 0.1 * s.facts.pot ? `the numbers are too rough to tell ${compared} apart` : `${compared} are too close to tell apart`;

/** False for amounts that would print as "0 bb". */
export const isVisible = (s: Spot, cents: number): boolean => cents >= 0.05 * s.facts.bb;

/* ------------------------------------------------------------------ */
/* People                                                              */
/* ------------------------------------------------------------------ */

export const rivalName = (s: Spot): string => s.rival?.name ?? 'your opponents';

/**
 * The same for a sentence about how they play. Every number here is one of
 * balanced play. Whoever is known to play differently must not get it pinned on
 * them, least of all next to their real one.
 */
export const opponent = (s: Spot): string =>
  s.facts.reads?.players.some(({ seat }) => seat === s.rival?.seat) ? 'a balanced opponent' : rivalName(s);

/** "Kit's hands", "their hands" */
export const theirHands = (s: Spot): string => (s.solo ? `${opponent(s)}'s hands` : 'their hands');
/** "Kit folds", "everyone folds" */
export const folds = (s: Spot): string => {
  if (s.solo) return `${opponent(s)} folds`;
  return s.facts.reads ? 'in balanced play everyone folds' : 'everyone folds';
};

/** "Kit calls", or "Kit calls or raises" where raises are a real part of it. */
export function staysIn(s: Spot): string {
  const verb = (s.bet?.response?.raise ?? 0) >= 0.03 ? 'calls or raises' : 'calls';
  return `${s.solo ? opponent(s) : 'someone'} ${verb}`;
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
  if (s.duel) return `against the hands ${opponent(s)} ${move(s)} here`;
  if (s.facts.street > 0) return `against ${counted(s.facts.opponents, s.facts.reads ? 'balanced opponent' : 'opponent')}`;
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

/** What putting in more than the others is called here: "bet", "raise", or "re-raise" where somebody has raised. */
export function betWord({ facing, facts: { street, spot } }: Spot): string {
  if (!facing && street > 0) return 'bet';
  return facing && spot !== 'open' && spot !== 'vs-limp' && spot !== 'vs-bet' ? 're-raise' : 'raise';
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

export const chance = (s: Spot): string => chanceText(s.facts);

/** How often balanced play takes one of these options, out of the same percents that the bars and the tables of the review show. */
export function often({ facts: { options } }: Spot, some: readonly OptionFacts[], share = (o: OptionFacts): number => o.freq): string {
  const all = [...options].sort(byAggression);
  const percents = mixPercents(all.map(share));
  const total = (read: (o: OptionFacts, i: number) => number): number => all.reduce((sum, o, i) => sum + (some.includes(o) ? read(o, i) : 0), 0);
  return percentAs(total((_, i) => percents[i]), total(share));
}

/** The same with all hands of the range. */
export const oftenInRange = (s: Spot, kind: ActionClass): string => often(s, ofClass(s.facts.options, kind), (o) => o.rangeFreq);

export const cost = (s: Spot): string => givenUp(s.verdict, s.facts.bb, s.units);

export const winsWhenCalled = (s: Spot): string => percent(s.folds?.equityWhenCalled ?? 0);
export const foldsGot = (s: Spot): string => percent(s.folds?.folds ?? 0);
export const foldsNeeded = (s: Spot): string => percent(s.folds?.needed ?? 0);
/** For the folds that a raise needs, where they have to make it better than a call and not only better than giving up. */
export const toBeatCalling = (s: Spot, facts = s.facts): string => (s.facing && isVisible(s, quietEv(facts)) ? ' to beat calling' : '');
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
export function hadText(s: Spot, had = chance(s)): string {
  if (losesValue(s)) return `${had}, which plays like ${percent(s.likes)}`;
  return losesMost(s) ? `${had}, most of which later bets would take away` : had;
}

/* ------------------------------------------------------------------ */
/* Putting sentences together                                          */
/* ------------------------------------------------------------------ */

/** The sentence for the middle of another one. Names and hands like "AK" keep their capitals. */
function within(s: Spot, sentence: string): string {
  const startsWithName = (s.rival !== null && sentence.startsWith(s.rival.name)) || /^[A-Z]{2}/.test(sentence);
  return startsWithName ? sentence : sentence.charAt(0).toLowerCase() + sentence.slice(1);
}

/**
 * The first sentence of a text. Praise comes in front of a fine decision
 * ("Good fold: you needed ..."), nothing in front of a correction or a hint.
 */
export function lead(s: Spot, praise: string, sentence: string): string {
  if (s.mode !== 'praise') return capital(sentence);
  return `${needsScope(s, sentence) ? `${praise === 'Well played' ? 'Right' : praise} in balanced play` : praise}: ${within(s, sentence)}`;
}

/**
 * Another play earns more against the players who are really there. Then a text
 * that has nothing but praise for this one has to say where that holds.
 */
const needsScope = ({ outdone }: Spot, text: string): boolean => outdone && !/\bbalanced (?:play|opponent)/i.test(text);

/** The same for a text without praise. */
export const inBalancedPlay = (s: Spot, text: string): string =>
  s.mode === 'praise' && needsScope(s, text) ? `In balanced play ${within(s, text)}` : text;

/**
 * What was at stake, as a closing sentence with a space in front: the cost of
 * an error, the margin of a fine decision, nothing where it is too small to say.
 */
export function stakes(s: Spot): string {
  const { verdict, did, should, gain, alternative } = s;
  if (s.mode !== 'correct') {
    if (!alternative || gain <= s.certainGap || !isVisible(s, gain)) return '';
    return ` ${capital(doing(s, s.me))} is worth about ${average(s, gain)} more than ${doing(s, alternative)}.`;
  }
  if (!isVisible(s, verdict.loss) || did === should) return '';
  const loss = cost(s);
  if (did === 'fold') {
    return should === 'passive' ? ` Folding gives up ${loss}.` : ` ${capital(doing(s, s.best))} is worth ${loss} more.`;
  }
  if (should === 'fold') return ` Folding saves ${loss}.`;
  const quiet = s.facing ? 'Just calling' : 'Checking';
  return did === 'passive' ? ` ${quiet} gives up ${loss}.` : ` ${quiet} is better by ${loss}.`;
}

type Texts = readonly string[];

/** Different words per level. A level without its own words gets the standard ones. */
export const byLevel = (s: Spot, texts: { readonly standard: Texts } & Partial<Record<Level, Texts>>): Texts =>
  texts[s.level] ?? texts.standard;
