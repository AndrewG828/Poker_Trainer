/**
 * How the engine numbers the table: in the order of the betting after the flop,
 * so the small blind is 0 and the button comes last. Heads-up the button posts
 * the small blind, which makes the big blind number 0.
 */
import type { BotStyle, SeatProfile } from './types';

export const toEngineSeat = (seat: number, button: number, players: number): number => (seat - button - 1 + players) % players;

export const fromEngineSeat = (index: number, button: number, players: number): number => (button + 1 + index) % players;

/** In the engine's order (engine/src/style.rs). */
const STYLES: readonly BotStyle[] = ['gto', 'adaptive', 'tag', 'lag', 'nit', 'station', 'maniac'];

export const styleCode = (style: SeatProfile['style']): number => (style === 'human' ? -1 : STYLES.indexOf(style));

/** Recreational styles stray from balanced play on purpose, so the coach's ranges fit them less well. */
export const isOffPolicy = (style: SeatProfile['style']): boolean => style !== 'human' && style !== 'gto' && style !== 'adaptive';

/** The number under which the engine remembers a player: 64-bit FNV-1a of the id. */
export function playerNumber(id: string): bigint {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(id)) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  return hash;
}
