/**
 * The rules of no-limit hold'em for 2 to 8 players, and the only place where
 * chips move.
 *
 * A hand is a list of events. `createHand` and `act` decide which events follow
 * and `applyEvent` is the only code that changes stacks, bets and the pot. The
 * view replays the same events through the same function, so the table can never
 * show anything else than what the rules say.
 *
 * The betting rules match `struct Betting` in engine/src/tree.rs, which the
 * solver uses, down to the price of a call: it never contains chips that no
 * opponent could win (see `priceFor`).
 *
 * Order of events once nobody can bet any more: refund of the uncalled part,
 * reveals (last aggressor of the street first, otherwise the first player after
 * the button), the remaining streets, awards, end. Side pots are awarded before
 * the main pot, last side pot first, the way a dealer does it. `result.pots`
 * lists the main pot first.
 */
import { CARD_COUNT } from './cards';
import { score } from './evaluator';
import type {
  Action,
  Cents,
  HandConfig,
  HandEvent,
  HandState,
  Legal,
  PlayerState,
  Position,
  PotResult,
  Street,
} from './types';

/* ------------------------------------------------------------------ */
/* Seats and positions                                                 */
/* ------------------------------------------------------------------ */

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const HERO = 0;

const POSITIONS: Readonly<Record<number, readonly Position[]>> = {
  2: ['BTN', 'BB'],
  3: ['BTN', 'SB', 'BB'],
  4: ['BTN', 'SB', 'BB', 'CO'],
  5: ['BTN', 'SB', 'BB', 'HJ', 'CO'],
  6: ['BTN', 'SB', 'BB', 'LJ', 'HJ', 'CO'],
  7: ['BTN', 'SB', 'BB', 'UTG', 'LJ', 'HJ', 'CO'],
  8: ['BTN', 'SB', 'BB', 'UTG', '+1', 'LJ', 'HJ', 'CO'],
};

/** Position names clockwise from the button. */
export const positions = (players: number): readonly Position[] => POSITIONS[players];

type Table = Pick<HandConfig, 'button' | 'seats'>;

export function positionOf(config: Table, seat: number): Position {
  const n = config.seats.length;
  return positions(n)[(seat - config.button + n) % n];
}

/** All seats clockwise, starting with the one after `seat` and ending with `seat` itself. */
export const seatsAfter = (config: Table, seat: number): number[] =>
  config.seats.map((_, i) => (seat + 1 + i) % config.seats.length);

/** Heads-up the button posts the small blind. */
export const smallBlindSeat = (config: Table): number =>
  config.seats.length === 2 ? config.button : (config.button + 1) % config.seats.length;

export const bigBlindSeat = (config: Table): number => (smallBlindSeat(config) + 1) % config.seats.length;

/** Seats in the order they act before the flop. */
export const preflopOrder = (config: Table): number[] => seatsAfter(config, bigBlindSeat(config));

/** Seats in the order they act on the flop, turn and river. */
export const postflopOrder = (config: Table): number[] => seatsAfter(config, config.button);

/** Whether the player to act comes before the last one who raised in the order of the flop. */
export function actsBeforeRaiser({ config, events, toAct }: HandState): boolean {
  const raise = events.findLast((e) => e.t === 'action' && e.action.kind === 'raise');
  const order = postflopOrder(config);
  return raise?.t === 'action' && order.indexOf(toAct) < order.indexOf(raise.seat);
}

/* ------------------------------------------------------------------ */
/* Pots                                                                */
/* ------------------------------------------------------------------ */

export interface Pot {
  readonly amount: Cents;
  readonly eligible: readonly number[];
}

/**
 * Splits what everybody has put in into main pot and side pots, main pot first.
 * `totals` are contributions per seat, folded players included.
 */
export function sidePots(totals: readonly Cents[], folded: readonly boolean[]): Pot[] {
  const live = totals.flatMap((_, seat) => (folded[seat] ? [] : [seat]));
  const levels = [...new Set(live.map((seat) => totals[seat]))].sort((a, b) => a - b);
  return levels.map((level, i) => {
    const from = i === 0 ? 0 : levels[i - 1];
    // Whatever folded players put in above the highest level belongs to the last pot.
    const to = i === levels.length - 1 ? Infinity : level;
    return {
      amount: totals.reduce((sum, total) => sum + Math.max(0, Math.min(total, to) - from), 0),
      eligible: live.filter((seat) => totals[seat] >= level),
    };
  });
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

/** The part of a hand that events change. */
export type Progress = Pick<
  HandState,
  'street' | 'board' | 'players' | 'toAct' | 'currentBet' | 'lastRaise' | 'acted' | 'ever' | 'pot' | 'over'
>;

/** Full stacks, nothing posted. */
export const beforeFirstEvent = (config: HandConfig): Progress => ({
  street: 0,
  board: [],
  players: config.seats.map(({ stack }) => ({ stack, bet: 0, total: 0, folded: false, allIn: false })),
  toAct: -1,
  currentBet: 0,
  lastRaise: config.bb,
  acted: 0,
  ever: 0,
  pot: 0,
  over: false,
});

/** Moves chips between a player's stack and the table; negative amounts come back. */
function put(p: PlayerState, amount: Cents): PlayerState {
  const stack = p.stack - amount;
  return { ...p, stack, bet: p.bet + amount, total: p.total + amount, allIn: stack === 0 };
}

const replaceAt = <T>(list: readonly T[], index: number, item: T): T[] => list.map((x, i) => (i === index ? item : x));

/** Bets in front of the players go to the middle. The pot already counts them. */
const sweep = (players: readonly PlayerState[]): PlayerState[] => players.map((p) => (p.bet === 0 ? p : { ...p, bet: 0 }));

export function applyEvent(config: HandConfig, before: Progress, event: HandEvent): Progress {
  const idle: Progress = { ...before, toAct: -1 };
  switch (event.t) {
    case 'post': {
      const players = replaceAt(idle.players, event.seat, put(idle.players[event.seat], event.amount));
      const pot = idle.pot + event.amount;
      if (event.blind === 'sb') return { ...idle, players, pot, currentBet: event.amount };
      // A big blind that is short of chips still sets the full price for everybody else.
      return passTurn({ ...idle, players, pot, currentBet: config.bb }, event.seat);
    }
    case 'action': {
      const { seat, action, added } = event;
      const player = idle.players[seat];
      const acting = action.kind === 'fold' ? { ...player, folded: true } : put(player, added);
      const aggressive = action.kind === 'bet' || action.kind === 'raise';
      const increase = action.to - idle.currentBet;
      const full = aggressive && increase >= idle.lastRaise;
      const bit = 1 << seat;
      const after: Progress = {
        ...idle,
        players: replaceAt(idle.players, seat, acting),
        pot: idle.pot + added,
        currentBet: aggressive ? action.to : idle.currentBet,
        lastRaise: full ? increase : idle.lastRaise,
        acted: full ? bit : idle.acted | bit,
        ever: idle.ever | bit,
      };
      return passTurn(after, seat);
    }
    case 'street': {
      const after: Progress = {
        ...idle,
        street: event.street,
        board: [...idle.board, ...event.cards],
        players: sweep(idle.players),
        currentBet: 0,
        lastRaise: config.bb,
        acted: 0,
        ever: 0,
      };
      return passTurn(after, config.button);
    }
    case 'refund': {
      const players = replaceAt(idle.players, event.seat, put(idle.players[event.seat], -event.amount));
      return {
        ...idle,
        players,
        pot: idle.pot - event.amount,
        currentBet: Math.max(...players.map((p) => p.bet)),
      };
    }
    case 'reveal':
      return { ...idle, players: sweep(idle.players), currentBet: 0 };
    case 'award': {
      const won = (seat: number): Cents => event.pot.shares.find((share) => share.seat === seat)?.amount ?? 0;
      const players = sweep(idle.players).map((p, seat) => {
        const stack = p.stack + won(seat);
        return { ...p, stack, allIn: !p.folded && stack === 0 };
      });
      return { ...idle, players, pot: idle.pot - event.pot.amount, currentBet: 0 };
    }
    case 'end':
      return { ...idle, over: true };
  }
}

/* ------------------------------------------------------------------ */
/* Whose turn it is, and what they may do                              */
/* ------------------------------------------------------------------ */

type Betting = Pick<Progress, 'players' | 'currentBet' | 'acted'>;

const countLive = (players: readonly PlayerState[]): number => players.filter((p) => !p.folded).length;
/** Players who still have chips to bet with. */
const countActive = (players: readonly PlayerState[]): number => players.filter((p) => !p.folded && p.stack > 0).length;

/** The most a live opponent of `seat` can have in front of them on this street. */
function deepestOpponent(players: readonly PlayerState[], seat: number): Cents {
  return Math.max(0, ...players.map((p, i) => (i === seat || p.folded ? 0 : p.bet + p.stack)));
}

/**
 * Chips `seat` has to add to stay in. With a big blind that is all-in for less
 * than the full amount, everybody still has to match the full big blind, but
 * only as far as some opponent has chips to win or lose.
 */
function priceFor({ players, currentBet }: Betting, seat: number): Cents {
  const { stack, bet } = players[seat];
  return Math.max(0, Math.min(stack, Math.min(currentBet, deepestOpponent(players, seat)) - bet));
}

/** Gives the turn to the next player with a decision after `from`, or to nobody when the street is over. */
function passTurn(p: Progress, from: number): Progress {
  const { players, acted } = p;
  const active = countActive(players);
  for (let step = 1; step <= players.length; step++) {
    const seat = (from + step) % players.length;
    if (players[seat].folded || players[seat].stack === 0) continue;
    const mayStillAct = (acted & (1 << seat)) === 0 && active > 1;
    if (priceFor(p, seat) > 0 || mayStillAct) return { ...p, toAct: seat };
  }
  return p;
}

/** What the player whose turn it is may do. Any whole number of cents between `raise.min` and `raise.max` is allowed. */
export function legal(state: HandState): Legal | null {
  const seat = state.toAct;
  if (seat < 0) return null;
  const { players, currentBet, lastRaise, ever } = state;
  const { bet, stack } = players[seat];
  const toCall = priceFor(state, seat);
  const max = Math.min(bet + stack, deepestOpponent(players, seat));
  // Somebody who has already acted may only raise again if the bet has since gone up by a full raise.
  const open = (ever & (1 << seat)) === 0 || currentBet - bet >= lastRaise;
  return {
    seat,
    toCall,
    fold: { kind: 'fold', to: bet },
    check: toCall === 0 ? { kind: 'check', to: bet } : null,
    call: toCall > 0 ? { kind: 'call', to: bet + toCall } : null,
    raise:
      open && max > currentBet
        ? { kind: currentBet === 0 ? 'bet' : 'raise', min: Math.min(currentBet + lastRaise, max), max }
        : null,
  };
}

/** Why `action` is not possible, or null if it is. */
function objection(options: Legal, { kind, to }: Action): string | null {
  switch (kind) {
    case 'fold':
      return to === options.fold?.to ? null : `folding leaves ${options.fold?.to} in front, not ${to}`;
    case 'check':
      if (!options.check) return `cannot check, it costs ${options.toCall} to call`;
      return to === options.check.to ? null : `checking leaves ${options.check.to} in front, not ${to}`;
    case 'call':
      if (!options.call) return 'has nothing to call';
      return to === options.call.to ? null : `calls to ${options.call.to}, not to ${to}`;
    default:
      if (!options.raise) return `may not ${kind}`;
      if (options.raise.kind !== kind) return `can ${options.raise.kind}, not ${kind}`;
      if (!Number.isInteger(to)) return `cannot ${kind} to ${to}, amounts are whole cents`;
      if (to < options.raise.min || to > options.raise.max)
        return `cannot ${kind} to ${to}, only from ${options.raise.min} to ${options.raise.max}`;
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* Playing a hand                                                      */
/* ------------------------------------------------------------------ */

const push = (state: HandState, event: HandEvent): HandState => ({
  ...state,
  ...applyEvent(state.config, state, event),
  events: [...state.events, event],
});

function nextStreet(state: HandState): HandState {
  const street = (state.street + 1) as Exclude<Street, 0>;
  const cards = street === 1 ? state.config.runout.slice(0, 3) : [state.config.runout[street + 1]];
  return push(state, { t: 'street', street, cards });
}

/** Gives back the part of the highest bet that nobody matched. */
function refundUncalled(state: HandState): HandState {
  const totals = state.players.map((p) => p.total);
  const highest = Math.max(...totals);
  const seat = totals.indexOf(highest);
  const amount = highest - Math.max(...totals.filter((_, i) => i !== seat));
  return amount > 0 ? push(state, { t: 'refund', seat, amount }) : state;
}

/** The last player to bet or raise on this street shows first, otherwise the first one after the button. */
function showdownOrder(state: HandState): number[] {
  const last = state.events.findLast(
    (e) => e.t === 'action' && e.street === state.street && (e.action.kind === 'bet' || e.action.kind === 'raise'),
  );
  const { config, players } = state;
  const order = last?.t === 'action' ? [last.seat, ...seatsAfter(config, last.seat).slice(0, -1)] : postflopOrder(config);
  return order.filter((seat) => !players[seat].folded);
}

/** Best hands share the pot. Cents that cannot be split go to the first winner after the button. */
function awardPot(state: HandState, { amount, eligible }: Pot): PotResult {
  const { config, board } = state;
  const strength = (seat: number): number => (eligible.length > 1 ? score([...config.seats[seat].hole, ...board]) : 0);
  const best = Math.max(...eligible.map(strength));
  const winners = postflopOrder(config).filter((seat) => eligible.includes(seat) && strength(seat) === best);
  const share = Math.floor(amount / winners.length);
  const odd = amount - share * winners.length;
  return { amount, eligible, shares: winners.map((seat, i) => ({ seat, amount: i === 0 ? share + odd : share })) };
}

function finish(state: HandState): HandState {
  const pots = sidePots(
    state.players.map((p) => p.total),
    state.players.map((p) => p.folded),
  ).map((pot) => awardPot(state, pot));
  const paid = pots.toReversed().reduce((s, pot) => push(s, { t: 'award', pot }), state);
  const done = push(paid, { t: 'end' });
  const won = new Set(pots.flatMap((pot) => pot.shares.map((share) => share.seat)));
  return {
    ...done,
    result: {
      net: done.players.map((p, seat) => p.stack - state.config.seats[seat].stack),
      showdown: countLive(state.players) > 1,
      winners: [...won].sort((a, b) => a - b),
      pots,
    },
  };
}

/** Adds everything that happens before somebody has to decide again. */
function settle(state: HandState): HandState {
  if (state.toAct >= 0) return state;
  if (countLive(state.players) < 2) return finish(refundUncalled(state));
  if (state.street < 3 && countActive(state.players) > 1) return nextStreet(state);
  let s = refundUncalled(state);
  for (const seat of showdownOrder(s)) s = push(s, { t: 'reveal', seat, hole: s.config.seats[seat].hole });
  while (s.street < 3) s = nextStreet(s);
  return finish(s);
}

function checkConfig({ seats, button, sb, bb, chip, runout }: HandConfig): void {
  const demand = (ok: boolean, problem: string): void => {
    if (!ok) throw new Error(`Cannot start the hand: ${problem}.`);
  };
  const isAmount = (x: number): boolean => Number.isInteger(x) && x > 0;
  demand(seats.length >= MIN_PLAYERS && seats.length <= MAX_PLAYERS, `${seats.length} players`);
  demand(seats[button] !== undefined, `there is no seat ${button} for the button`);
  demand(isAmount(sb) && isAmount(bb) && isAmount(chip) && sb <= bb, `blinds ${sb}/${bb}, chip ${chip}`);
  for (const { id, stack } of seats) demand(isAmount(stack), `${id} has a stack of ${stack}`);
  const cards = [...seats.flatMap((seat) => seat.hole), ...runout];
  const valid = cards.every((card) => Number.isInteger(card) && card >= 0 && card < CARD_COUNT);
  demand(valid && cards.length === 2 * seats.length + 5, 'the cards are not valid');
  demand(new Set(cards).size === cards.length, 'a card was dealt twice');
}

/** Posts the blinds. Whoever cannot afford a blind posts what they have. */
export function createHand(config: HandConfig): HandState {
  checkConfig(config);
  const post = (state: HandState, seat: number, blind: 'sb' | 'bb'): HandState =>
    push(state, { t: 'post', seat, blind, amount: Math.min(config[blind], config.seats[seat].stack) });
  const empty: HandState = { config, ...beforeFirstEvent(config), events: [], result: null };
  // With the big blind all-in for no more than the small blind there is nothing left to decide.
  return settle(post(post(empty, smallBlindSeat(config), 'sb'), bigBlindSeat(config), 'bb'));
}

/** Plays one action and everything that follows from it without a further decision. */
export function act(state: HandState, action: Action): HandState {
  const options = legal(state);
  if (!options) throw new Error('Illegal action: nobody has to act.');
  const problem = objection(options, action);
  if (problem) throw new Error(`Illegal action: seat ${options.seat} ${problem}.`);
  const { bet, stack } = state.players[options.seat];
  const added = action.to - bet;
  const allIn = action.kind !== 'fold' && added === stack;
  return settle(
    push(state, { t: 'action', seat: options.seat, street: state.street, action, added, allIn }),
  );
}
