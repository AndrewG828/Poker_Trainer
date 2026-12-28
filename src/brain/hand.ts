/** What the bots' worker is told about a hand, and how an engine is kept in step with one. */
import type { Action, Card, Cents, HandState } from '@/poker/types';
import type { Engine } from './engine';
import { playerNumber, styleCode, toEngineSeat } from './seats';
import type { SeatProfile } from './types';

export type Move = { readonly action: Action } | { readonly cards: readonly Card[] };

/**
 * Everything the bots may know. There is no place for anybody's hole cards or
 * for board cards that are still to come, so they cannot leak into a decision.
 */
export interface PublicHand {
  readonly id: string;
  readonly button: number;
  readonly sb: Cents;
  readonly bb: Cents;
  readonly chip: Cents;
  readonly stacks: readonly Cents[];
  readonly seats: readonly SeatProfile[];
  readonly moves: readonly Move[];
  readonly over: boolean;
  /** Whether a person is still in the hand. */
  readonly isWatched: boolean;
  readonly counts: boolean;
}

export function publicPart({ config, events, over, players }: HandState, profiles: readonly SeatProfile[], counts = true): PublicHand {
  const { id, button, sb, bb, chip } = config;
  const seats = config.seats.map((seat) => profiles.find((p) => p.id === seat.id) ?? ({ id: seat.id, style: 'gto' } as const));
  return {
    id,
    button,
    sb,
    bb,
    chip,
    stacks: config.seats.map((seat) => seat.stack),
    seats,
    moves: events.flatMap((e): Move[] => (e.t === 'action' ? [{ action: e.action }] : e.t === 'street' ? [{ cards: e.cards }] : [])),
    over,
    isWatched: seats.some(({ style }, i) => style === 'human' && !players[i].folded),
    counts,
  };
}

export const isSameAction = (a: Action, b: Action): boolean => a.kind === b.kind && a.to === b.to;

function isSameMove(a: Move, b: Move): boolean {
  if ('cards' in a) return 'cards' in b && a.cards.length === b.cards.length && a.cards.every((card, i) => card === b.cards[i]);
  return 'action' in b && isSameAction(a.action, b.action);
}

/** True if somebody who has seen the first `seen` moves of `before` can go on with `hand`. */
export const continues = (hand: PublicHand, before: PublicHand, seen: number): boolean =>
  hand.id === before.id &&
  hand.button === before.button &&
  hand.moves.length >= seen &&
  hand.stacks.length === before.stacks.length &&
  hand.stacks.every((stack, i) => stack === before.stacks[i]) &&
  before.moves.slice(0, seen).every((move, i) => isSameMove(move, hand.moves[i]));

export function startHand(engine: Engine, hand: PublicHand, seed: number): void {
  const players = hand.stacks.length;
  const inOrder = hand.seats.map((seat, i) => ({ seat, stack: hand.stacks[i], index: toEngineSeat(i, hand.button, players) }));
  engine.start(
    inOrder
      .sort((a, b) => a.index - b.index)
      .map(({ seat, stack }) => ({ stack, style: styleCode(seat.style), id: playerNumber(seat.id) })),
    hand,
    seed,
  );
}
