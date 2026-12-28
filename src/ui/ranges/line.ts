/**
 * A line of preflop actions, one letter each: f(old), c(all, limp or check),
 * r(aise), a(ll-in). The charts say what is played; here the rules say whose
 * turn it is, so nothing has to be loaded to know that.
 */
import type { ChartNode, Line } from '@/brain/types';
import type { ChartSpot } from '@/coach/doubt';
import { positions } from '@/poker/rules';
import type { ActionKind, Position } from '@/poker/types';

type Token = ChartNode['actions'][number]['token'];

/** Seats in the order they act before the flop. */
export function orderOf(players: number): readonly Position[] {
  const clockwise = positions(players);
  // Heads-up the button has the small blind and acts first.
  return players === 2 ? clockwise : [...clockwise.slice(3), ...clockwise.slice(0, 3)];
}

/**
 * Who still has to act if nobody raises from here on, the next player first.
 * Empty when the betting is over, null for a line that cannot be played.
 */
export function waitingAfter(players: number, line: Line): readonly Position[] | null {
  const order = orderOf(players);
  let waiting = [...order];
  let live = [...order];
  let isAllIn = false;
  for (const token of line) {
    const seat = waiting.shift();
    if (!seat || !'fcra'.includes(token)) return null;
    if (token === 'f') live = live.filter((other) => other !== seat);
    if (isRaise(token)) {
      // All stacks are the same, so nobody can raise an all-in.
      if (isAllIn) return null;
      isAllIn = token === 'a';
      const at = order.indexOf(seat);
      waiting = [...order.slice(at + 1), ...order.slice(0, at)].filter((other) => live.includes(other));
    }
    if (live.length === 1) waiting = [];
  }
  return waiting;
}

export const isRaise = (token: string): boolean => token === 'r' || token === 'a';

/** Raises so far, the first one included. */
export const raisesIn = (line: Line): number => [...line].filter(isRaise).length;

/** One action of the line, with its size. */
export interface Step {
  readonly seat: Position;
  readonly token: Token;
  readonly kind: ActionKind;
  /** What the player has put in after it, in big blinds. */
  readonly toBb: number;
  readonly allIn: boolean;
}

/** The charts along a line, from the first player's to the one that is shown. Every one of them has somebody to act. */
export type Trail = readonly ChartNode[];

export const lastOf = (trail: Trail): ChartNode => trail[trail.length - 1];

/** After an all-in that was called, or that answered a re-raise, some charts know nothing but folding. That is no decision to look at. */
export const hasChoice = ({ actions }: ChartNode): boolean => actions.length > 1;

/** What was done at every chart of a trail but the last. */
export function stepsOf(trail: Trail): readonly Step[] {
  const { line } = lastOf(trail);
  return trail.slice(0, -1).flatMap((node, i): Step[] => {
    const action = node.actions.find(({ token }) => token === line[i]);
    return action && node.position ? [{ seat: node.position, ...action }] : [];
  });
}

type Bets = Readonly<Partial<Record<Position, number>>>;

/** What everybody has in front of them after a trail, in big blinds: blinds and bets. */
export function betsAfter(trail: Trail): Bets {
  const bets: Partial<Record<Position, number>> = { [trail[0].players === 2 ? 'BTN' : 'SB']: 0.5, BB: 1 };
  for (const { seat, kind, toBb } of stepsOf(trail)) if (kind !== 'fold') bets[seat] = toBb;
  return bets;
}

export function spotAfter(trail: Trail): ChartSpot {
  const { players, position, depth } = lastOf(trail);
  const did = new Map(stepsOf(trail).map(({ seat, kind }) => [seat, kind]));
  const bets = betsAfter(trail);
  const others = orderOf(players).filter((seat) => seat !== position && did.get(seat) !== 'fold');
  const entered = others.filter((seat) => did.has(seat));
  const rivals = entered.length > 0 ? entered : others;
  const price = Math.max(...Object.values(bets));
  return {
    potBbOnceCalled: potAfter(trail) + price - ((position && bets[position]) ?? 0),
    players,
    rivals: rivals.length,
    raises: stepsOf(trail).filter(({ kind }) => kind === 'raise').length,
    canBetLater: price < depth && rivals.some((seat) => (bets[seat] ?? 0) < depth),
  };
}

/** Big blinds in the middle and in front of the players. */
export const potAfter = (trail: Trail): number => Object.values(betsAfter(trail)).reduce((sum, bet) => sum + bet, 0);
