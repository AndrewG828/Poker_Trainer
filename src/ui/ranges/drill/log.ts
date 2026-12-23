/** How the drill is going: results, the streak, and the hands that have to come back. */
import type { Line } from '@/brain/types';
import { FIRST_SETUP, type Setup } from '../address';
import { type Kind, kindOf, KINDS } from './spots';

export type Focus = Kind | 'all';

export interface Result {
  readonly kind: Kind;
  readonly ok: boolean;
}

/** One question: this hand after this line. */
export interface Spot extends Setup {
  readonly line: Line;
  /** Cell of the grid. */
  readonly hand: number;
}

/** A hand that went wrong and comes back until it has gone right often enough. */
export interface Lapse extends Spot {
  /** Number of answers after which it is due. */
  readonly due: number;
  /** How often in a row it was right since. */
  readonly passed: number;
}

export interface DrillLog {
  readonly setup: Setup;
  readonly focus: Focus;
  /** Answers so far. */
  readonly count: number;
  readonly streak: number;
  /** Longest streak ever. */
  readonly record: number;
  /** The last answers, the newest at the end. */
  readonly results: readonly Result[];
  readonly lapses: readonly Lapse[];
}

export const NEW_LOG: DrillLog = { setup: FIRST_SETUP, focus: 'all', count: 0, streak: 0, record: 0, results: [], lapses: [] };

/** Hands in between before a mistake comes back: soon, a little later, and in one of the next sessions. */
const RETURNS = [3, 12, 40];
const KEPT_RESULTS = 240;
const KEPT_LAPSES = 60;

const isSame = (a: Spot, b: Spot): boolean => a.hand === b.hand && a.line === b.line && a.players === b.players && a.depth === b.depth;

/** The log after one more answer. */
export function record(log: DrillLog, spot: Spot, ok: boolean): DrillLog {
  const count = log.count + 1;
  const streak = ok ? log.streak + 1 : 0;
  const before = log.lapses.find((lapse) => isSame(lapse, spot));
  const passed = ok ? (before?.passed ?? 0) + 1 : 0;
  const wait = ok && !before ? undefined : RETURNS[passed];
  const { players, depth, line, hand } = spot;
  return {
    ...log,
    count,
    streak,
    record: Math.max(log.record, streak),
    results: [...log.results, { kind: kindOf(players, line), ok }].slice(-KEPT_RESULTS),
    lapses: [
      ...log.lapses.filter((lapse) => lapse !== before),
      ...(wait === undefined ? [] : [{ players, depth, line, hand, due: count + wait, passed }]),
    ].slice(-KEPT_LAPSES),
  };
}

/** The mistake that has waited longest among those that belong to the chosen practice. */
export function dueLapse({ setup, focus, count, lapses }: DrillLog): Lapse | null {
  const due = lapses.filter(
    (lapse) =>
      lapse.due <= count && lapse.players === setup.players && lapse.depth === setup.depth && (focus === 'all' || kindOf(lapse.players, lapse.line) === focus),
  );
  return due.reduce<Lapse | null>((first, lapse) => (first && first.due <= lapse.due ? first : lapse), null);
}

export interface Score {
  readonly right: number;
  readonly of: number;
}

const scoreOf = (results: readonly Result[]): Score => ({ right: results.filter(({ ok }) => ok).length, of: results.length });

/** The last fifty answers. */
export const recentScore = ({ results }: DrillLog): Score => scoreOf(results.slice(-50));

/** The last forty answers of every kind that has any. */
export const scoresByKind = ({ results }: DrillLog): ReadonlyMap<Kind, Score> =>
  new Map(
    KINDS.map((kind) => [kind, scoreOf(results.filter((result) => result.kind === kind).slice(-40))] as const).filter(([, { of }]) => of > 0),
  );

/** Answers of one kind before anything can be said about it. */
const ENOUGH = 8;

/** The kind that goes worst, once there is enough to compare. Null while everything goes well. */
export function weakestKind(log: DrillLog): Kind | null {
  const known = [...scoresByKind(log)].filter(([, { of }]) => of >= ENOUGH).map(([kind, { right, of }]) => ({ kind, rate: right / of }));
  if (known.length < 2) return null;
  const [worst, next] = known.sort((a, b) => a.rate - b.rate);
  return worst.rate < 0.95 && worst.rate < next.rate ? worst.kind : null;
}
