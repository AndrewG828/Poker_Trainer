/**
 * What is on screen after the first `cursor` events of a hand. The live table
 * and the replayer both draw this. It is a pure replay through `applyEvent`; a
 * whole hand takes a small fraction of a millisecond, so nothing is cached.
 *
 * Bets in front of the players go to the middle with the next street, with the
 * first reveal, or with the award, whichever comes first.
 */
import { evaluate } from './evaluator';
import { applyEvent, beforeFirstEvent, HERO, positionOf, sidePots, type Pot, type Progress } from './rules';
import type { Card, Cents, HandConfig, HandEvent, Hole, SeatView, TableView } from './types';

/** The last thing each seat did since the latest street began. */
function lastActions(events: readonly HandEvent[]): Map<number, SeatView['last']> {
  const last = new Map<number, SeatView['last']>();
  for (const e of events.slice(events.findLastIndex((x) => x.t === 'street') + 1)) {
    if (e.t === 'post') last.set(e.seat, { kind: e.blind, to: e.amount });
    if (e.t === 'action') last.set(e.seat, { kind: e.action.kind, to: e.action.to });
  }
  return last;
}

/** Pots in the middle, without live bets and without those already paid out. Always at least the main pot. */
function openPots({ players }: Progress, paid: number): Pot[] {
  const pots = sidePots(
    players.map((p) => p.total - p.bet),
    players.map((p) => p.folded),
  );
  return pots.length > paid ? pots.slice(0, pots.length - paid) : [{ amount: 0, eligible: pots[0].eligible }];
}

/**
 * Whether something happened between two views of a hand. Its last event only ends it, so whatever else
 * is different then comes from another way to play the hand, and nobody saw it happen.
 */
export const isStep = (before: TableView, now: TableView): boolean => now.cursor === before.cursor + 1 && !now.over;

export function viewAt(config: HandConfig, events: readonly HandEvent[], cursor: number): TableView {
  const shown = events.slice(0, Math.max(0, cursor));
  const now = shown.reduce((state, event) => applyEvent(config, state, event), beforeFirstEvent(config));

  const faceUp = new Map<number, Hole>([[HERO, config.seats[HERO].hole]]);
  const awards: Extract<HandEvent, { t: 'award' }>['pot'][] = [];
  let showdown = false;
  for (const e of shown) {
    if (e.t === 'reveal') {
      faceUp.set(e.seat, e.hole);
      showdown = true;
    }
    if (e.t === 'award') awards.push(e.pot);
  }

  const shares = awards.flatMap((pot) => pot.shares);
  const wonBy = (seat: number): Cents => shares.reduce((sum, s) => sum + (s.seat === seat ? s.amount : 0), 0);
  const last = lastActions(shown);

  const seats = config.seats.map(({ id, name }, seat): SeatView => {
    const { stack, bet, folded, allIn } = now.players[seat];
    const hole = faceUp.get(seat) ?? null;
    return {
      seat,
      id,
      name,
      position: positionOf(config, seat),
      stack,
      bet,
      folded,
      allIn,
      last: last.get(seat) ?? null,
      hole,
      value: hole && now.board.length >= 3 ? evaluate([...hole, ...now.board]) : null,
      won: wonBy(seat),
    };
  });

  // The pot being paid out right now decides which cards light up, so the main pot has the last word.
  const paying = showdown ? (awards.at(-1)?.shares ?? []) : [];
  const winningCards = new Set<Card>(paying.flatMap((share) => seats[share.seat].value?.best ?? []));

  return {
    config,
    cursor: shown.length,
    street: now.street,
    board: now.board,
    seats,
    pot: now.pot,
    collected: now.pot - now.players.reduce((sum, p) => sum + p.bet, 0),
    pots: openPots(now, awards.length),
    toAct: now.toAct,
    winners: seats.filter((s) => s.won > 0).map((s) => s.seat),
    winningCards: [...winningCards],
    over: now.over,
  };
}
