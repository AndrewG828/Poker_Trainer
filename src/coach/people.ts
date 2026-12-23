/** The players with a style of their own: of what kind they are, and how a sentence names them. */
import type { BotStyle, DecisionFacts } from '@/brain/types';
import { listed } from './words';

export interface Player {
  readonly seat: number;
  readonly name: string;
  readonly style: BotStyle;
}

/** Who stays in with too many hands, and who with too few. */
export const LOOSE: ReadonlySet<BotStyle> = new Set<BotStyle>(['station', 'maniac', 'lag']);
export const TIGHT: ReadonlySet<BotStyle> = new Set<BotStyle>(['nit', 'tag']);
/** Who bets when nobody else does, and who waits. */
export const EAGER: ReadonlySet<BotStyle> = new Set<BotStyle>(['maniac', 'lag']);
export const PASSIVE: ReadonlySet<BotStyle> = new Set<BotStyle>(['station', 'nit']);

/** Everybody still in the hand who plays their own way. */
export const playersOf = ({ reads, villains }: DecisionFacts): readonly Player[] =>
  (reads?.players ?? []).map(({ seat, style }) => ({
    seat,
    style,
    name: villains.find((v) => v.seat === seat)?.name ?? 'your opponent',
  }));

/** Everybody by name, but nobody wants to read a list of the whole table: "Otis", "Otis and Gus", "these players" */
export const named = (players: readonly Player[]): string =>
  players.length > 2 ? 'these players' : listed(players.map(({ name }) => name));

/** What they do, with the star in front of the verb: "only *bets strong hands" is "Gus only bets strong hands" and "Gus and Ulla only bet strong hands". */
export const say = (players: readonly Player[], what: string): string =>
  `${named(players)} ${what.replace(/\*(\S+)s\b/g, players.length > 1 ? '$1' : '$1s')}`;
