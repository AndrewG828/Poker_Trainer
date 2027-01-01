/** Checks for everything that is read from storage or from a file. They never throw. */
import type {
  BotStyle,
  DecisionFacts,
  LuckPoint,
  OptionFacts,
  RangeClass,
  ReadFacts,
  ReadOption,
  SpotKind,
  Tier,
  VillainFacts,
} from '@/brain/types';
import type {
  ActionClass,
  DecisionSummary,
  Explanation,
  Grade,
  HandFlags,
  HandReview,
  HandSummary,
  Outcome,
  OutcomeTone,
  PriceBar,
  ReadNote,
  ReviewedDecision,
  TermKey,
  Verdict,
} from '@/coach/types';
import { replay } from '@/poker/script';
import type { Action, ActionKind, Card, HandConfig, Hole, Position, SeatStart, Street } from '@/poker/types';
import type { Bot, HandScript, OpponentMix, SavedSession, SeenPlay, TableSetup, TableTotals } from './types';

export type Guard<T> = (value: unknown) => value is T;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
export const isNumber = (value: unknown): value is number => Number.isFinite(value);
export const isInteger = (value: unknown): value is number => Number.isSafeInteger(value);
/** Whole and not negative: counters, indexes and amounts of money. */
export const isCount = (value: unknown): value is number => isInteger(value) && value >= 0;
/** A moment that can be shown: every date formatter throws beyond these limits. */
export const isTime = (value: unknown): value is number => isNumber(value) && Math.abs(value) <= 8.64e15;
export const isText = (value: unknown): value is string => typeof value === 'string';
export const isFlag = (value: unknown): value is boolean => typeof value === 'boolean';

const is =
  <const T extends string>(word: T): Guard<T> =>
  (value): value is T =>
    value === word;

/** Listing the words as keys makes the compiler complain when the type gains or loses one. */
export const oneOf =
  <T extends string>(words: Readonly<Record<T, true>>): Guard<T> =>
  (value): value is T =>
    isText(value) && Object.hasOwn(words, value);

export const orNull =
  <T>(guard: Guard<T>): Guard<T | null> =>
  (value): value is T | null =>
    value === null || guard(value);

export const orMissing =
  <T>(guard: Guard<T>): Guard<T | undefined> =>
  (value): value is T | undefined =>
    value === undefined || guard(value);

export const listOf =
  <T>(guard: Guard<T>): Guard<readonly T[]> =>
  (value): value is readonly T[] =>
    Array.isArray(value) && value.every(guard);

const recordOf =
  <T>(guard: Guard<T>): Guard<Readonly<Record<string, T>>> =>
  (value): value is Readonly<Record<string, T>> =>
    isRecord(value) && Object.values(value).every(guard);

export function shape<T>(fields: { readonly [K in keyof T]-?: Guard<T[K]> }): Guard<T> {
  const checks = Object.entries(fields) as [string, Guard<unknown>][];
  return (value): value is T => isRecord(value) && checks.every(([key, check]) => check(value[key]));
}

const isPositive = (value: unknown): value is number => isNumber(value) && value > 0;
export const isAmount = (value: unknown): value is number => isCount(value) && value > 0;
export const isPlayers = (value: unknown): value is number => isInteger(value) && value >= 2 && value <= 8;
const isCard = (value: unknown): value is Card => isCount(value) && value <= 51;
export const isCards = listOf(isCard);
export const isHole = (value: unknown): value is Hole => isCards(value) && value.length === 2;
const isRunout = (value: unknown): value is HandConfig['runout'] => isCards(value) && value.length === 5;
const isBoard = (value: unknown): value is readonly Card[] => isCards(value) && value.length <= 5;
const isStreet = (value: unknown): value is Street => isCount(value) && value <= 3;

const isStyle = oneOf<BotStyle>({ gto: true, adaptive: true, tag: true, lag: true, nit: true, station: true, maniac: true });
const isActionKind = oneOf<ActionKind>({ fold: true, check: true, call: true, bet: true, raise: true });
const isPosition = oneOf<Position>({ BTN: true, SB: true, BB: true, UTG: true, '+1': true, LJ: true, HJ: true, CO: true });
const isMix = oneOf<OpponentMix>({ gto: true, adaptive: true, mixed: true, friendly: true });
const isActionClass = oneOf<ActionClass>({ fold: true, passive: true, aggressive: true });
const isGrade = oneOf<Grade>({ best: true, good: true, inaccuracy: true, mistake: true, blunder: true });
const isSpot = oneOf<SpotKind>({
  open: true,
  'vs-limp': true,
  'vs-open': true,
  squeeze: true,
  'vs-3bet': true,
  'vs-4bet': true,
  'vs-5bet': true,
  'first-to-act': true,
  'checked-to': true,
  'vs-bet': true,
  'vs-raise': true,
});

/** Colours end up in style sheets, where a backup from somewhere else must not smuggle in anything else. */
const isColor = (value: unknown): value is string => isText(value) && /^#[\da-f]{6}$/i.test(value);

/* ---- table and hands ---- */

const isSetup = shape<TableSetup>({
  players: isPlayers,
  bb: isAmount,
  depth: isPositive,
  opponents: isMix,
  freshStacks: isFlag,
});

export const isBot = shape<Bot>({
  id: isText,
  name: isText,
  style: isStyle,
  colors: (value): value is Bot['colors'] => listOf(isColor)(value) && value.length === 2,
  blurb: isText,
  person: orMissing(isFlag),
});

const isConfig = shape<HandConfig>({
  id: isText,
  number: isCount,
  button: isCount,
  sb: isAmount,
  bb: isAmount,
  chip: isAmount,
  seats: listOf(shape<SeatStart>({ id: isText, name: isText, stack: isCount, hole: isHole })),
  runout: isRunout,
  hidden: orMissing(listOf(isCount)),
});

const isAction = shape<Action>({ kind: isActionKind, to: isCount });

const isScriptShape = shape<HandScript>({ config: isConfig, actions: listOf(isAction) });

/** A hand the rules can really play through. An update of the app may be stricter than the version that stored it. */
export const isScript = (value: unknown): value is HandScript => {
  if (!isScriptShape(value)) return false;
  try {
    replay(value);
    return true;
  } catch {
    return false;
  }
};

const isTotals = shape<TableTotals>({
  net: isInteger,
  seen: recordOf(shape<SeenPlay>({ hands: isCount, entered: isCount, raised: isCount, bets: isCount, calls: isCount })),
});

const isSessionShape = shape<SavedSession>({
  setup: isSetup,
  bots: listOf(isBot),
  stacks: listOf(isCount),
  button: isCount,
  handNumber: isCount,
  boughtIn: isCount,
  hands: isCount,
  startedAt: isTime,
  script: orNull(isScript),
  totals: orMissing(isTotals),
});

/** A session that can really be continued: every seat has a player, a stack and, during a hand, cards. */
export const isSession = (value: unknown): value is SavedSession => {
  if (!isSessionShape(value)) return false;
  const { players } = value.setup;
  return (
    value.bots.length === players - 1 &&
    value.stacks.length === players &&
    value.button < players &&
    (value.script === null || value.script.config.seats.length === players)
  );
};

/** Null when the table could not be continued. If only its totals are damaged it goes on without them. */
export function readSession(data: unknown): SavedSession | null {
  if (isSession(data)) return data;
  const table = isRecord(data) && { ...data, totals: undefined };
  return isSession(table) ? table : null;
}

/* ---- history ---- */

const isDecision = shape<DecisionSummary>({
  street: isStreet,
  spot: isSpot,
  position: isPosition,
  inPosition: isFlag,
  initiative: isFlag,
  betFaced: isNumber,
  did: isActionClass,
  gto: shape<DecisionSummary['gto']>({ fold: isNumber, passive: isNumber, aggressive: isNumber }),
  grade: isGrade,
  lossBb: isNumber,
  trivial: isFlag,
  templateId: isText,
});

const isFlags = shape<HandFlags>({
  vpip: isFlag,
  pfr: isFlag,
  threeBet: orNull(isFlag),
  foldToThreeBet: orNull(isFlag),
  cbet: orNull(isFlag),
  foldToCbet: orNull(isFlag),
  sawFlop: isFlag,
  wentToShowdown: isFlag,
  wonShowdown: isFlag,
  aggressive: isCount,
  calls: isCount,
});

export const isSummary = shape<HandSummary>({
  id: isText,
  time: isTime,
  players: isPlayers,
  position: isPosition,
  bb: isAmount,
  net: isInteger,
  expectedNet: isNumber,
  lossBb: isNumber,
  hole: isHole as Guard<HandSummary['hole']>,
  board: isBoard,
  decisions: listOf(isDecision),
  flags: isFlags,
  practice: isFlag,
  friends: orMissing(isFlag),
  reviewed: isFlag,
});

const isWalk = ({ flags, net }: HandSummary): boolean => !flags.vpip && !flags.sawFlop && net > 0;

/** Older versions did not store whether a hand was reviewed. */
export function readSummary(data: unknown): HandSummary | null {
  if (!isRecord(data) || isFlag(data.reviewed)) return isSummary(data) ? data : null;
  const hand = { ...data, reviewed: true };
  return isSummary(hand) ? { ...hand, reviewed: hand.decisions.length > 0 || isWalk(hand) } : null;
}

/* ---- reviews ---- */

const isTier = oneOf<Tier>({ solver: true, multiway: true, estimate: true, none: true });
const isTone = oneOf<OutcomeTone>({ good: true, bad: true, neutral: true });
const isRangeClass = oneOf<RangeClass>({
  'straight-flush': true,
  quads: true,
  'full-house': true,
  flush: true,
  straight: true,
  set: true,
  trips: true,
  'two-pair': true,
  overpair: true,
  'top-pair': true,
  'middle-pair': true,
  'weak-pair': true,
  'flush-draw': true,
  'straight-draw': true,
  'ace-high': true,
  nothing: true,
});
const isTerm = oneOf<TermKey>({
  equity: true,
  'pot-odds': true,
  'realised-equity': true,
  range: true,
  'range-advantage': true,
  'nut-advantage': true,
  'fold-equity': true,
  mdf: true,
  spr: true,
  blockers: true,
  'implied-odds': true,
  'reverse-implied-odds': true,
  'value-bet': true,
  bluff: true,
  'semi-bluff': true,
  'bluff-catcher': true,
  protection: true,
  'pot-control': true,
  'continuation-bet': true,
  'three-bet': true,
  squeeze: true,
  overbet: true,
  position: true,
  ev: true,
  'mixed-strategy': true,
  gto: true,
  exploit: true,
  variance: true,
  cooler: true,
});

const isGrid = listOf(isNumber);

/** Points at one entry of a list, or at none with -1. */
const pointsInto = (list: readonly unknown[], index: number): boolean => index >= -1 && index < list.length;

const isResponse = orNull(
  shape<NonNullable<OptionFacts['response']>>({
    fold: isNumber,
    equityWhenCalled: isNumber,
    equityWhenFolded: isNumber,
    raise: isNumber,
  }),
);

const isOption = shape<OptionFacts>({
  action: isAction,
  allIn: isFlag,
  freq: isNumber,
  ev: isNumber,
  noise: isNumber,
  rangeFreq: isNumber,
  response: isResponse,
});

const isReads = shape<ReadFacts>({
  players: listOf(shape<ReadFacts['players'][number]>({ seat: isCount, style: isStyle })),
  options: listOf(shape<ReadOption>({ freq: isNumber, ev: isNumber, noise: isNumber, response: isResponse })),
  equity: isNumber,
});

const isVillain = shape<VillainFacts>({
  seat: isCount,
  position: isPosition,
  name: isText,
  grid: isGrid,
  combos: isNumber,
  width: isNumber,
  beaten: isNumber,
  classes: listOf(shape<VillainFacts['classes'][number]>({ key: isRangeClass, share: isNumber, beaten: isNumber })),
});

const isFacts = shape<DecisionFacts>({
  index: isCount,
  event: isCount,
  street: isStreet,
  board: isBoard,
  hole: isHole,
  position: isPosition,
  spot: isSpot,
  bb: isAmount,
  pot: isNumber,
  toCall: isNumber,
  stack: isNumber,
  effective: isNumber,
  invested: isNumber,
  spr: isNumber,
  opponents: isCount,
  behind: isCount,
  inPosition: isFlag,
  initiative: isFlag,
  betFaced: isNumber,
  bettor: isInteger,
  tier: isTier,
  options: listOf(isOption),
  chosen: isInteger,
  equity: isNumber,
  rangeEquity: isNumber,
  nuts: shape<DecisionFacts['nuts']>({ hero: isNumber, villain: isNumber }),
  rank: isNumber,
  next: orNull(shape<NonNullable<DecisionFacts['next']>>({ outs: isNumber, hit: isNumber, danger: isNumber, volatility: isNumber })),
  blockers: shape<DecisionFacts['blockers']>({ value: isNumber, bluffs: isNumber }),
  rangeGrid: isGrid,
  strategyGrid: listOf(isGrid),
  villains: listOf(isVillain),
  offPolicy: isFlag,
  reads: orMissing(orNull(isReads)),
});

const isVerdict = shape<Verdict>({
  grade: isGrade,
  loss: isNumber,
  lossBb: isNumber,
  free: isFlag,
  edge: isFlag,
  sizeOnly: isFlag,
  best: isInteger,
  trivial: isFlag,
  read: orMissing(isFlag),
  unsure: orMissing(isFlag),
});

const isExplanation = shape<Explanation>({
  id: isText,
  headline: isText,
  body: isText,
  points: listOf(isText),
  terms: listOf(isTerm),
});

const isSpan = (value: unknown): value is readonly [number, number] => Array.isArray(value) && value.length === 2 && value.every(isNumber);

type PriceOf<K extends PriceBar['kind']> = Extract<PriceBar, { readonly kind: K }>;
const isCallPrice = shape<PriceOf<'call'>>({ kind: is('call'), needed: isNumber, had: isNumber, span: orMissing(isSpan), playsLike: orNull(isNumber) });
const isBetPrice = shape<PriceOf<'bet'>>({ kind: is('bet'), foldsNeeded: isNumber, folds: isNumber, equityWhenCalled: isNumber });
const isPrice = (value: unknown): value is PriceBar => isCallPrice(value) || isBetPrice(value);

const isNote = shape<ReadNote>({ best: isInteger, gainBb: isNumber, who: isText, headline: isText, body: isText });

const isReviewedShape = shape<ReviewedDecision>({
  facts: isFacts,
  verdict: isVerdict,
  text: isExplanation,
  price: orNull(isPrice),
  reads: orMissing(orNull(isNote)),
});
const isReviewed = (value: unknown): value is ReviewedDecision => {
  if (!isReviewedShape(value)) return false;
  const { facts, verdict, reads } = value;
  const { options } = facts;
  const pointsRight = [facts.chosen, verdict.best, reads?.best ?? -1].every((index) => pointsInto(options, index));
  return pointsRight && (!facts.reads || facts.reads.options.length === options.length);
};

const isReviewShape = shape<HandReview>({
  handId: isText,
  decisions: listOf(isReviewed),
  focus: isInteger,
  lossBb: isNumber,
  net: isNumber,
  outcome: shape<Outcome>({ tone: isTone, label: isText, text: isText }),
  luck: listOf(shape<LuckPoint>({ street: isStreet, board: isBoard, vsRange: orNull(isNumber), vsCards: orNull(isNumber), pot: isNumber })),
  allInLuck: orNull(isNumber),
});

/**
 * A review the screens can show without a second look. One that an older version
 * wrote in another format is not: the hand is then shown without it.
 */
export const isReview = (value: unknown): value is HandReview => isReviewShape(value) && pointsInto(value.decisions, value.focus);
