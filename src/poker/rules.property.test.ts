/** Thousands of random hands, checked against the rules written down a second time in a different way. */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { seededRng } from './cards';
import { act, legal } from './rules';
import { replay, scriptOf, stateAt } from './script';
import { naivePots, naiveScore, randomHand } from './testing';
import type { Action, Cents, HandConfig, HandState, Legal } from './types';
import { viewAt } from './view';

const HANDS = 4_000;

/** Every state of a random hand, from the blinds to the end. */
const randomHands = fc.nat().map((seed) => randomHand(seededRng(seed)));

/** Checks a property on many random hands. The seed of a failing one is in the report. */
const forManyHands = (check: (states: readonly HandState[]) => void, numRuns = HANDS): Promise<void> =>
  fc.assert(fc.property(randomHands, check), { numRuns });

const sum = (numbers: readonly number[]): number => numbers.reduce((a, b) => a + b, 0);
const chipsAtStart = (config: HandConfig): Cents => sum(config.seats.map((seat) => seat.stack));

/* ------------------------------------------------------------------ */
/* The referee: works from the list of actions only                    */
/* ------------------------------------------------------------------ */

interface Player {
  stack: Cents;
  bet: Cents;
  folded: boolean;
  /** Bet level when this player last acted on the street, or null. */
  matched: Cents | null;
}

/** What the player to act may do, derived from the events alone. Null when nobody has a decision. */
function referee({ config, events }: HandState): Omit<Legal, 'fold' | 'check' | 'call'> | null {
  const n = config.seats.length;
  const players = config.seats.map((seat): Player => ({ stack: seat.stack, bet: 0, folded: false, matched: null }));
  const pay = (player: Player, to: Cents): void => {
    player.stack -= to - player.bet;
    player.bet = to;
  };
  let level = 0;
  let step = config.bb;
  let turn = config.button;
  for (const e of events) {
    if (e.t === 'post') {
      pay(players[e.seat], Math.min(players[e.seat].stack, e.blind === 'sb' ? config.sb : config.bb));
      level = e.blind === 'sb' ? config.sb : config.bb;
      turn = e.seat;
    } else if (e.t === 'street') {
      for (const player of players) Object.assign(player, { bet: 0, matched: null });
      level = 0;
      step = config.bb;
      turn = config.button;
    } else if (e.t === 'action') {
      const player = players[e.seat];
      if (e.action.kind === 'fold') player.folded = true;
      else pay(player, e.action.to);
      if (e.action.to > level) {
        step = Math.max(step, e.action.to - level);
        level = e.action.to;
      }
      player.matched = level;
      turn = e.seat;
    } else return null;
  }

  const rivals = (seat: number): Player[] => players.filter((p, i) => i !== seat && !p.folded);
  for (let i = 1; i <= n; i++) {
    const seat = (turn + i) % n;
    const { stack, bet, folded, matched } = players[seat];
    if (folded || stack === 0 || rivals(seat).length === 0) continue;
    // No rival can put in more than this, so more would only come back.
    const reach = Math.max(...rivals(seat).map((p) => p.bet + p.stack));
    const toCall = Math.max(0, Math.min(stack, Math.min(level, reach) - bet));
    const someoneCanAnswer = rivals(seat).some((p) => p.stack > 0);
    if (toCall === 0 && (matched !== null || !someoneCanAnswer)) continue;
    const max = Math.min(bet + stack, reach);
    const mayRaise = max > level && (matched === null || level - matched >= step);
    return {
      seat,
      toCall,
      raise: mayRaise ? { kind: level === 0 ? 'bet' : 'raise', min: Math.min(level + step, max), max } : null,
    };
  }
  return null;
}

function isAccepted(state: HandState, action: Action): boolean {
  try {
    act(state, action);
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Illegal action')) return false;
    throw error;
  }
}

describe('random hands', () => {
  it('offer exactly the moves the rules allow, to the right player', async () => {
    let decisions = 0;
    let reopened = 0;
    let closed = 0;
    await forManyHands((states) => {
      for (const state of states) {
        const options = legal(state);
        const expected = referee(state);
        if (!options || !expected) {
          expect(options).toBe(expected);
          continue;
        }
        const { fold, check, call, ...rest } = options;
        expect(rest).toEqual(expected);
        const { bet } = state.players[options.seat];
        expect(fold).toEqual({ kind: 'fold', to: bet });
        expect(check).toEqual(options.toCall === 0 ? { kind: 'check', to: bet } : null);
        expect(call).toEqual(options.toCall > 0 ? { kind: 'call', to: bet + options.toCall } : null);
        decisions++;
        const again = (state.ever & (1 << options.seat)) !== 0;
        if (again && options.raise) reopened++;
        if (again && !options.raise && state.players.some((p, i) => i !== options.seat && p.stack > 0 && !p.folded)) closed++;
      }
    });
    // The interesting situations really came up.
    expect(decisions).toBeGreaterThan(20_000);
    expect(reopened).toBeGreaterThan(500);
    expect(closed).toBeGreaterThan(100);
  });

  it('accept everything that is offered and nothing else', async () => {
    await forManyHands((states) => {
      for (const state of states) {
        const options = legal(state);
        if (!options) continue;
        const { fold, check, call, raise } = options;
        const offered = [fold, check, call].filter((action) => action !== null);
        const refused: Action[] = [];
        const current = state.players[options.seat].bet;
        if (check) refused.push({ kind: 'call', to: current });
        else refused.push({ kind: 'check', to: current });
        if (call) refused.push({ kind: 'call', to: call.to + 1 }, { kind: 'call', to: call.to - 1 });
        if (raise) {
          const { kind, min, max } = raise;
          for (const to of [min, max, Math.floor((min + max) / 2)]) offered.push({ kind, to });
          for (const to of [min - 1, max + 1, min + 0.5]) refused.push({ kind, to });
          refused.push({ kind: kind === 'bet' ? 'raise' : 'bet', to: min });
        } else refused.push({ kind: 'raise', to: state.currentBet + state.config.bb });
        expect(offered.filter((action) => !isAccepted(state, action))).toEqual([]);
        expect(refused.filter((action) => isAccepted(state, action))).toEqual([]);
      }
    }, 1_500);
  });

  it('never create, lose or owe a chip', async () => {
    await forManyHands((states) => {
      const { config, events } = states[states.length - 1];
      const chips = chipsAtStart(config);
      for (let cursor = 0; cursor <= events.length; cursor++) {
        const { seats, pot, pots, collected } = viewAt(config, events, cursor);
        expect({
          chips: sum(seats.map((s) => s.stack)) + pot,
          pot: collected + sum(seats.map((s) => s.bet)),
          collected: sum(pots.map((p) => p.amount)),
          inDebt: seats.filter((s) => s.stack < 0 || s.bet < 0),
          wronglyAllIn: seats.filter((s) => s.allIn !== (s.stack === 0 && !s.folded)),
        }).toEqual({ chips, pot, collected, inDebt: [], wronglyAllIn: [] });
      }
    });
  });

  it('divide the money the way a cent-by-cent count does', async () => {
    let sidePots = 0;
    let splits = 0;
    await forManyHands((states) => {
      const { config, events, result, players, board } = states[states.length - 1];
      expect(result).not.toBeNull();
      const { pots, net, showdown, winners } = result!;
      const folded = players.map((p) => p.folded);
      const paidIn = config.seats.map((_, seat) =>
        sum(events.map((e) => (e.t === 'post' && e.seat === seat ? e.amount : e.t === 'action' && e.seat === seat ? e.added : 0))),
      );
      // The uncalled part: what the largest stake exceeds the second largest by.
      const [first, second] = [...paidIn].sort((a, b) => b - a);
      const refund = events.find((e) => e.t === 'refund');
      if (first === second) expect(refund).toBeUndefined();
      else expect(refund).toEqual({ t: 'refund', seat: paidIn.indexOf(first), amount: first - second });
      const totals = paidIn.map((total) => Math.min(total, second));
      expect(players.map((p) => p.total)).toEqual(totals);

      const expected = naivePots(totals, folded);
      expect(pots.map(({ amount, eligible }) => ({ amount, eligible }))).toEqual(expected);

      const won = config.seats.map(() => 0);
      for (const { amount, eligible, shares } of pots) {
        const strength = (seat: number): number => (showdown ? naiveScore([...config.seats[seat].hole, ...board]) : 0);
        const best = Math.max(...eligible.map(strength));
        const n = config.seats.length;
        const fromButton = (seat: number): number => (seat - config.button - 1 + n) % n;
        const best5 = eligible.filter((seat) => strength(seat) === best).sort((a, b) => fromButton(a) - fromButton(b));
        const each = Math.floor(amount / best5.length);
        expect(shares).toEqual(
          best5.map((seat, i) => ({ seat, amount: i === 0 ? amount - each * (best5.length - 1) : each })),
        );
        for (const share of shares) won[share.seat] += share.amount;
        if (best5.length > 1) splits++;
      }
      if (pots.length > 1) sidePots++;

      expect(sum(net)).toBe(0);
      expect(net).toEqual(won.map((amount, seat) => amount - totals[seat]));
      expect(players.map((p) => p.stack)).toEqual(config.seats.map((seat, i) => seat.stack + net[i]));
      expect(winners).toEqual(won.flatMap((amount, seat) => (amount > 0 ? [seat] : [])));
      expect(showdown).toBe(folded.filter((f) => !f).length > 1);
    });
    expect(sidePots).toBeGreaterThan(300);
    expect(splits).toBeGreaterThan(30);
  });

  it('tell the same story in the view as in the state', async () => {
    await forManyHands((states) => {
      for (const state of states) {
        const { config, events, street, board, pot, toAct, over } = state;
        const view = viewAt(config, events, events.length);
        expect({
          cursor: view.cursor,
          street: view.street,
          board: view.board,
          pot: view.pot,
          toAct: view.toAct,
          over: view.over,
          winners: view.winners,
          players: view.seats.map(({ stack, bet, folded, allIn }) => ({ stack, bet, folded, allIn })),
        }).toEqual({
          cursor: events.length,
          street,
          board,
          pot,
          toAct,
          over,
          winners: state.result?.winners ?? [],
          players: state.players.map(({ stack, bet, folded, allIn }) => ({ stack, bet, folded, allIn })),
        });
      }
    });
  });

  it('follow the script they were recorded in', async () => {
    await forManyHands((states) => {
      const final = states[states.length - 1];
      expect(replay(scriptOf(final))).toEqual(final);
      const open = states.filter((state) => state.toAct === 0);
      open.forEach((state, i) => expect(stateAt(scriptOf(final), i)).toEqual(state));
      expect(() => stateAt(scriptOf(final), open.length)).toThrow('no number');
    }, 1_000);
  });

  it('tell their events in order', async () => {
    await forManyHands((states) => {
      const { events, config } = states[states.length - 1];
      const order = events.map((e) => e.t).join(' ');
      expect(order).toMatch(
        /^post post( action)*(( street)( action)+)*( refund)?(( reveal){2,}( street)*)?( award)+ end$/,
      );
      const board = events.flatMap((e) => (e.t === 'street' ? [...e.cards] : []));
      expect(board).toEqual(config.runout.slice(0, board.length));
      if (order.includes('reveal')) expect(board).toHaveLength(5);
    });
  });
});
