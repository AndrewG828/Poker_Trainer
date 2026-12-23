/** The part of the address after `#ranges?`: `players=6&depth=100&line=ff&hand=AJo`, or `view=drill`. */
import type { ChartIndex, Line } from '@/brain/types';
import { classCells, className } from '@/poker/cards';

export type View = 'charts' | 'drill';

export interface Setup {
  readonly players: number;
  /** Stack in big blinds. */
  readonly depth: number;
}

export interface Place extends Setup {
  readonly line: Line;
  /** The hand that is read out, as a cell of the grid. */
  readonly hand: number | null;
}

export type Query = Readonly<Record<string, string>>;

export const FIRST_SETUP: Setup = { players: 6, depth: 100 };

const nearest = (options: readonly number[], wanted: number): number =>
  options.reduce((best, option) => (Math.abs(option - wanted) < Math.abs(best - wanted) ? option : best));

/** The setup with charts that comes closest. */
export const fitSetup = ({ players, depths }: ChartIndex, wanted: Setup): Setup => ({
  players: nearest(players, wanted.players),
  depth: nearest(depths, wanted.depth),
});

const numberIn = (text: string | undefined): number | null => (text && /^\d{1,4}(\.\d+)?$/.test(text) ? Number(text) : null);

/** Reads an address. What is missing or makes no sense comes from `before`. */
export function readPlace({ players, depth, line, hand }: Query, index: ChartIndex, before: Omit<Place, 'hand'>): Place {
  const isNew = players !== undefined || depth !== undefined || line !== undefined;
  const cell = classCells.find(({ name }) => name.toLowerCase() === hand?.toLowerCase());
  return {
    ...fitSetup(index, { players: numberIn(players) ?? before.players, depth: numberIn(depth) ?? before.depth }),
    line: isNew ? (/^[fcra]*/.exec(line ?? '')?.[0] ?? '') : before.line,
    hand: cell?.index ?? null,
  };
}

export const placeQuery = ({ players, depth, line, hand }: Place): Query => ({
  players: String(players),
  depth: String(depth),
  ...(line && { line }),
  ...(hand !== null && { hand: className(hand) }),
});
