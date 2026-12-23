import { describe, expect, it } from 'vitest';
import {
  act,
  bigBlindSeat,
  createHand,
  legal,
  positionOf,
  postflopOrder,
  preflopOrder,
  sidePots,
  smallBlindSeat,
} from './rules';
import { deal, play, playHand, trace } from './testing';
import type { Action } from './types';

const DEEP = 10_000;
const deep = (players: number): number[] => new Array<number>(players).fill(DEEP);

/** Everything but the board cards, which rarely matter. */
const withoutCards = (lines: readonly string[]): string[] => lines.map((line) => line.replace(/^(flop|turn|river).*/, '$1'));

const ROYAL = 'Ts Js Qs Ks As';

describe('seats and positions', () => {
  it.each([
    [2, 'BTN BB'],
    [3, 'BTN SB BB'],
    [4, 'CO BTN SB BB'],
    [5, 'HJ CO BTN SB BB'],
    [6, 'LJ HJ CO BTN SB BB'],
    [7, 'UTG LJ HJ CO BTN SB BB'],
    [8, 'UTG +1 LJ HJ CO BTN SB BB'],
  ])('names %i players in the order they act', (players, names) => {
    for (let button = 0; button < players; button++) {
      const config = deal(deep(players), { button });
      expect(preflopOrder(config).map((seat) => positionOf(config, seat)).join(' ')).toBe(names);
      expect(positionOf(config, button)).toBe('BTN');
    }
  });

  it('starts after the button from the flop on', () => {
    expect(postflopOrder(deal(deep(5), { button: 3 }))).toEqual([4, 0, 1, 2, 3]);
    expect(postflopOrder(deal(deep(2), { button: 0 }))).toEqual([1, 0]);
  });

  it('puts the blinds after the button, except heads-up', () => {
    const three = deal(deep(3), { button: 2 });
    expect([smallBlindSeat(three), bigBlindSeat(three)]).toEqual([0, 1]);
    const two = deal(deep(2), { button: 1 });
    expect([smallBlindSeat(two), bigBlindSeat(two)]).toEqual([1, 0]);
  });
});

describe('blinds and turn order', () => {
  it('lets the button post the small blind and act first heads-up, last after the flop', () => {
    const start = createHand(deal(deep(2), { button: 0 }));
    expect(trace(start)).toEqual(['0 sb 100', '1 bb 200']);
    expect(start).toMatchObject({ toAct: 0, pot: 300, currentBet: 200, street: 0, over: false });
    expect(legal(start)).toEqual({
      seat: 0,
      toCall: 100,
      fold: { kind: 'fold', to: 100 },
      check: null,
      call: { kind: 'call', to: 200 },
      raise: { kind: 'raise', min: 400, max: DEEP },
    });
    const flop = play(start, 'c x');
    expect(flop).toMatchObject({ street: 1, toAct: 1, pot: 400, currentBet: 0 });
    expect(play(flop, 'x')).toMatchObject({ street: 1, toAct: 0 });
    expect(play(flop, 'x x')).toMatchObject({ street: 2, toAct: 1 });
  });

  it('goes around from the first player after the big blind with more players', () => {
    const start = createHand(deal(deep(4), { button: 1 }));
    expect(trace(start)).toEqual(['2 sb 100', '3 bb 200']);
    expect(start.toAct).toBe(0);
    expect(play(start, 'c').toAct).toBe(1);
    expect(play(start, 'c c').toAct).toBe(2);
    expect(play(start, 'c c c').toAct).toBe(3);
    expect(play(start, 'c c c x')).toMatchObject({ street: 1, toAct: 2 });
    expect(play(start, 'c c f x')).toMatchObject({ street: 1, toAct: 3 });
  });

  it('gives the big blind an option after limps', () => {
    const limped = playHand(deep(3), 'c c');
    expect(limped).toMatchObject({ street: 0, toAct: 2 });
    expect(legal(limped)).toMatchObject({
      toCall: 0,
      check: { kind: 'check', to: 200 },
      call: null,
      raise: { kind: 'raise', min: 400, max: DEEP },
    });
    const raised = play(limped, '600');
    expect(legal(raised)).toMatchObject({ seat: 0, toCall: 400, raise: { min: 1000 } });
    expect(play(raised, 'c c')).toMatchObject({ street: 1, toAct: 1, pot: 1800 });
  });

  it('ends the hand when everybody folds to the big blind', () => {
    const hand = playHand(deep(3), 'f f');
    expect(trace(hand)).toEqual(['1 sb 100', '2 bb 200', '0 fold', '1 fold', 'refund 2 100', 'award 2:200', 'end']);
    expect(hand.result).toMatchObject({ net: [0, -100, 100], showdown: false, winners: [2] });
    expect(hand).toMatchObject({ over: true, toAct: -1, pot: 0 });
    expect(hand.players.map((p) => p.stack)).toEqual([DEEP, DEEP - 100, DEEP + 100]);
    expect(legal(hand)).toBeNull();
  });
});

describe('minimum and maximum raises', () => {
  const range = (stacks: readonly number[], line: string): unknown => {
    const raise = legal(playHand(stacks, line))?.raise;
    return raise && `${raise.kind} ${raise.min}-${raise.max}`;
  };

  it('asks for at least the last full raise', () => {
    expect(range(deep(3), '')).toBe(`raise 400-${DEEP}`);
    expect(range(deep(3), '500')).toBe(`raise 800-${DEEP}`);
    expect(range(deep(3), '500 1500')).toBe(`raise 2500-${DEEP}`);
    expect(range(deep(3), '500 1500 c')).toBe(`raise 2500-${DEEP}`);
    expect(range(deep(3), '500 1500 2500')).toBe(`raise 3500-${DEEP}`);
  });

  it('starts again at one big blind on every street', () => {
    expect(range(deep(3), '1500 c f')).toBe(`bet 200-${DEEP - 1500}`);
    expect(range(deep(3), '1500 c f | 300')).toBe(`raise 600-${DEEP - 1500}`);
    expect(range(deep(3), '1500 c f | 300 1000')).toBe(`raise 1700-${DEEP - 1500}`);
    expect(range(deep(3), '1500 c f | x 300 c')).toBe(`bet 200-${DEEP - 1800}`);
  });

  it('leaves only all-in when the stack is shorter than a minimum raise', () => {
    expect(range([350, DEEP, DEEP], '')).toBe('raise 350-350');
    expect(range([200, DEEP, DEEP], '')).toBeNull();
    expect(range([DEEP, DEEP, 1100], '600 f')).toBe('raise 1000-1100');
    expect(range([DEEP, DEEP, 900], '600 f')).toBe('raise 900-900');
  });

  it('never exceeds what the deepest live opponent can match', () => {
    expect(range([DEEP, 3000, 5000], '')).toBe('raise 400-5000');
    expect(range([DEEP, 3000, 5000], '600 c f |')).toBe('bet 200-2400');
    expect(range([5000, DEEP, 8000], '600')).toBe('raise 1000-8000');
    const jam = playHand([DEEP, 3000, 5000], '5000');
    expect(jam.players[0]).toMatchObject({ stack: 5000, allIn: false });
    expect(jam.events.at(-1)).toMatchObject({ added: 5000, allIn: false });
    expect(legal(play(jam, 'c'))).toMatchObject({ toCall: 4800, call: { kind: 'call', to: 5000 }, raise: null });
  });

  it('allows an all-in below the minimum bet', () => {
    const state = playHand([DEEP, DEEP, 350], 'c c x | x 150');
    expect(state.events.at(-1)).toMatchObject({ seat: 2, action: { kind: 'bet', to: 150 }, allIn: true });
    expect(legal(state)).toMatchObject({ seat: 0, toCall: 150, raise: { min: 350 } });
  });
});

describe('short all-ins', () => {
  // Seat 1 bets first on the flop; the short stacks have 200 less than here once they get there.
  const flop = (short: readonly number[]): number[] => [DEEP, DEEP, ...short];

  it('do not reopen the betting for a player who has already acted', () => {
    const state = playHand(flop([1300]), 'c c x | 800 1100');
    expect(state.players[2].allIn).toBe(true);
    // Seat 0 has not acted yet and may raise by the last full amount.
    expect(legal(state)).toMatchObject({ seat: 0, toCall: 1100, raise: { min: 1900, max: DEEP - 200 } });
    expect(legal(play(state, 'c'))).toMatchObject({ seat: 1, toCall: 300, raise: null });
    // After a full raise on top, seat 1 may raise again.
    expect(legal(play(state, '1900'))).toMatchObject({ seat: 1, raise: { min: 2700 } });
  });

  it('reopen it when they add up to a full raise', () => {
    const seat1 = (second: number, third: number): unknown => {
      const line = `c c c x | 1000 ${second} ${third} c`;
      return legal(playHand(flop([second + 200, third + 200]), line));
    };
    expect(seat1(1600, 2200)).toMatchObject({ seat: 1, toCall: 1200, raise: { min: 3200 } });
    expect(seat1(1500, 2000)).toMatchObject({ seat: 1, toCall: 1000, raise: { min: 3000 } });
    expect(seat1(1500, 1999)).toMatchObject({ seat: 1, toCall: 999, raise: null });
  });

  it('count the same way before the flop', () => {
    // Seat 3 raises by 400, seat 0 is all-in for 300 more.
    const state = playHand([900, DEEP, DEEP, DEEP], '600 900 f c');
    expect(legal(state)).toMatchObject({ seat: 3, toCall: 300, raise: null });
    // A limper facing a short all-in may not raise either, the big blind may.
    const limped = playHand([DEEP, 350, DEEP], 'c 350');
    expect(legal(limped)).toMatchObject({ seat: 2, toCall: 150, raise: { min: 550 } });
    expect(legal(play(limped, 'c'))).toMatchObject({ seat: 0, toCall: 150, raise: null });
  });

  it('keep the size of the last full raise as the minimum', () => {
    const state = playHand([DEEP, DEEP, 1300, DEEP], 'c c c x | 800 1100');
    expect(state).toMatchObject({ currentBet: 1100, lastRaise: 800 });
  });

  it('do not wipe the record of who has acted, full raises do', () => {
    const masks = (line: string): unknown => {
      const { acted, ever } = playHand([DEEP, DEEP, 1300, DEEP], line);
      return { acted, ever };
    };
    expect(masks('')).toEqual({ acted: 0, ever: 0 });
    expect(masks('c c')).toEqual({ acted: 0b1001, ever: 0b1001 });
    expect(masks('c c c x |')).toEqual({ acted: 0, ever: 0 });
    expect(masks('c c c x | 800')).toEqual({ acted: 0b0010, ever: 0b0010 });
    expect(masks('c c c x | 800 1100')).toEqual({ acted: 0b0110, ever: 0b0110 });
    expect(masks('c c c x | 800 1100 1900')).toEqual({ acted: 0b1000, ever: 0b1110 });
  });
});

describe('uncalled bets', () => {
  it('go back when everybody folds', () => {
    const hand = playHand(deep(2), '600 f');
    expect(trace(hand).slice(2)).toEqual(['0 raise 600', '1 fold', 'refund 0 400', 'award 0:400', 'end']);
    expect(hand.result?.net).toEqual([200, -200]);
    expect(hand.players[0].total).toBe(200);
  });

  it('go back in part when a shorter stack calls', () => {
    const hand = playHand([DEEP, DEEP, 3000], '8000 f c', { holes: ['7c 2d', undefined, 'Ac Ad'], board: '3h 8s 9d Jh Kc' });
    expect(withoutCards(trace(hand)).slice(2)).toEqual([
      '0 raise 8000',
      '1 fold',
      '2 call 3000 all-in',
      'refund 0 5000',
      'reveal 0',
      'reveal 2',
      'flop',
      'turn',
      'river',
      'award 2:6100',
      'end',
    ]);
    expect(hand.result?.net).toEqual([-3000, -100, 3100]);
  });

  it('do not exist when the bet was matched', () => {
    expect(trace(playHand(deep(2), 'a c')).some((line) => line.startsWith('refund'))).toBe(false);
  });
});

describe('the end of a hand', () => {
  const holes = ['Qh Qd', 'Ah Ad', 'Kh Kd'];
  const board = '2c 7s 9d Jh 3c';

  it('turns the cards over before an all-in run-out', () => {
    const hand = playHand(deep(2), 'a c', { board });
    expect(trace(hand).slice(2)).toEqual([
      `0 raise ${DEEP} all-in`,
      `1 call ${DEEP} all-in`,
      'reveal 0',
      'reveal 1',
      'flop 2c 7s 9d',
      'turn Jh',
      'river 3c',
      expect.stringMatching(/^award \d:20000$/),
      'end',
    ]);
    expect(hand.result?.showdown).toBe(true);
  });

  it('runs out the board as soon as only one player has chips left', () => {
    const hand = playHand([DEEP, 1000, 1000], 'c c x | 800 c c', { holes, board });
    expect(withoutCards(trace(hand)).slice(6)).toEqual([
      '1 bet 800 all-in',
      '2 call 800 all-in',
      '0 call 800',
      'reveal 1',
      'reveal 2',
      'reveal 0',
      'turn',
      'river',
      'award 1:3000',
      'end',
    ]);
  });

  it('starts the showdown with the last aggressor on the river', () => {
    const reveals = (line: string): string =>
      trace(playHand(deep(3), line, { holes, board }))
        .filter((e) => e.startsWith('reveal'))
        .map((e) => e.slice(7))
        .join(' ');
    expect(reveals('c c x | x x x | x x x | x x x')).toBe('1 2 0');
    expect(reveals('c c x | x x x | x x x | x 400 c c')).toBe('2 0 1');
    expect(reveals('c c x | x x x | x x x | 400 c 1000 c c')).toBe('0 1 2');
    expect(reveals('c c x | x x x | x 400 c c | x x x')).toBe('1 2 0');
    expect(reveals('c c x | x x x | x x x | x 400 c f')).toBe('2 0');
  });

  it('pays side pots before the main pot', () => {
    // Kings beat queens for the side pot, aces take the main pot.
    const hand = playHand([DEEP, 2000, 5000], 'a c c', { holes, board });
    expect(withoutCards(trace(hand)).slice(2)).toEqual([
      '0 raise 5000',
      '1 call 2000 all-in',
      '2 call 5000 all-in',
      'reveal 0',
      'reveal 1',
      'reveal 2',
      'flop',
      'turn',
      'river',
      'award 2:6000',
      'award 1:6000',
      'end',
    ]);
    expect(hand.result).toEqual({
      net: [-5000, 4000, 1000],
      showdown: true,
      winners: [1, 2],
      pots: [
        { amount: 6000, eligible: [0, 1, 2], shares: [{ seat: 1, amount: 6000 }] },
        { amount: 6000, eligible: [0, 2], shares: [{ seat: 2, amount: 6000 }] },
      ],
    });
  });

  it('gives odd cents to the first winner after the button', () => {
    const small = { sb: 1, bb: 2, board: ROYAL };
    const two = playHand([100, 100, 100], 'c f x | x x | x x | x x', small);
    expect(trace(two).at(-2)).toBe('award 2:3 0:2');
    expect(two.result?.net).toEqual([0, -1, 1]);
    // Eight cents for three players: both odd cents go to the same seat.
    const three = playHand([100, 100, 100, 100], 'c c c x | x x x f | x x x | x x x', { ...small, button: 1 });
    expect(trace(three).at(-2)).toBe('award 2:4 3:2 0:2');
    expect(three.result?.net).toEqual([0, -2, 2, 0]);
  });

  it('allows folding for free', () => {
    const hand = playHand(deep(2), 'c x | f');
    expect(trace(hand).slice(-3)).toEqual(['1 fold', 'award 0:400', 'end']);
    expect(hand.result).toMatchObject({ net: [200, -200], showdown: false });
  });
});

describe('blinds larger than a stack', () => {
  it('runs out at once when the small blind is all-in heads-up', () => {
    const hand = createHand(deal([60, DEEP]));
    expect(withoutCards(trace(hand))).toEqual([
      '0 sb 60',
      '1 bb 200',
      'refund 1 140',
      'reveal 1',
      'reveal 0',
      'flop',
      'turn',
      'river',
      expect.stringMatching(/^award/),
      'end',
    ]);
    expect(hand.over).toBe(true);
  });

  it('runs out at once when the big blind has no more than the small blind', () => {
    const hand = createHand(deal([DEEP, 50]));
    expect(withoutCards(trace(hand)).slice(0, 3)).toEqual(['0 sb 100', '1 bb 50', 'refund 0 50']);
    expect(hand.result?.pots[0].amount).toBe(100);
    expect(createHand(deal([DEEP, 100])).events.some((e) => e.t === 'refund')).toBe(false);
  });

  it('asks the small blind only for what the big blind has', () => {
    const start = createHand(deal([DEEP, 150]));
    expect(legal(start)).toMatchObject({ seat: 0, toCall: 50, call: { kind: 'call', to: 150 }, raise: null });
    expect(play(start, 'c').result?.pots).toMatchObject([{ amount: 300, eligible: [0, 1] }]);
    expect(play(start, 'f').result?.net).toEqual([-100, 100]);
  });

  it('keeps the full price when the big blind is short but others are not', () => {
    const start = createHand(deal([DEEP, DEEP, 50], { holes: ['7c 2d', undefined, 'Ac Ad'], board: '3h 8s 9d Jh Kc' }));
    expect(legal(start)).toMatchObject({ seat: 0, toCall: 200, raise: { min: 400, max: DEEP } });
    const hand = play(start, 'c f');
    expect(trace(hand).slice(4, 5)).toEqual(['refund 0 100']);
    // The small blind's extra 50 cents are not for the short stack.
    expect(hand.result?.pots).toEqual([
      { amount: 150, eligible: [0, 2], shares: [{ seat: 2, amount: 150 }] },
      { amount: 100, eligible: [0], shares: [{ seat: 0, amount: 100 }] },
    ]);
    expect(hand.result?.net).toEqual([0, -100, 100]);
  });

  it('charges no more than the longest opposing stack', () => {
    const start = createHand(deal([DEEP, 60, 150]));
    expect(legal(start)).toMatchObject({ seat: 0, toCall: 150, raise: null });
    expect(play(start, 'c').result?.pots).toMatchObject([
      { amount: 180, eligible: [0, 1, 2] },
      { amount: 180, eligible: [0, 2] },
    ]);
    // Everybody is short: seat 0 has 30 and needs 20 of them.
    const crumbs = createHand(deal([30, 20, 10]));
    expect(legal(crumbs)).toMatchObject({ toCall: 20, call: { kind: 'call', to: 20 }, raise: null });
    expect(play(crumbs, 'c').result?.pots).toMatchObject([
      { amount: 30, eligible: [0, 1, 2] },
      { amount: 20, eligible: [0, 1] },
    ]);
  });

  it('lets a player call all-in for less than the big blind', () => {
    const start = createHand(deal([120, DEEP, DEEP]));
    expect(legal(start)).toMatchObject({ toCall: 120, call: { kind: 'call', to: 120 }, raise: null });
    const state = play(start, 'c');
    expect(legal(state)).toMatchObject({ seat: 1, toCall: 100, raise: { min: 400 } });
    expect(play(state, 'c x')).toMatchObject({ street: 1, toAct: 1, pot: 520 });
  });
});

describe('sidePots', () => {
  it('splits by what the live players have put in', () => {
    expect(sidePots([50, 120, 120, 30], [false, false, false, true])).toEqual([
      { amount: 180, eligible: [0, 1, 2] },
      { amount: 140, eligible: [1, 2] },
    ]);
    // Chips of folded players above the highest live level stay in the last pot.
    expect(sidePots([50, 80], [false, true])).toEqual([{ amount: 130, eligible: [0] }]);
    expect(sidePots([100, 100, 100], [false, false, true])).toEqual([{ amount: 300, eligible: [0, 1] }]);
  });
});

describe('illegal actions', () => {
  const start = createHand(deal(deep(3)));
  const flop = play(start, 'c c x');

  it.each<[string, typeof start, Action, string]>([
    ['checking a bet', start, { kind: 'check', to: 0 }, 'seat 0 cannot check, it costs 200 to call'],
    ['calling the wrong amount', start, { kind: 'call', to: 150 }, 'seat 0 calls to 200, not to 150'],
    ['calling nothing', flop, { kind: 'call', to: 0 }, 'has nothing to call'],
    ['folding with an amount', start, { kind: 'fold', to: 5 }, 'folding leaves 0 in front'],
    ['checking with an amount', flop, { kind: 'check', to: 5 }, 'checking leaves 0 in front'],
    ['raising too little', start, { kind: 'raise', to: 399 }, 'only from 400 to 10000'],
    ['raising too much', start, { kind: 'raise', to: DEEP + 1 }, 'only from 400 to 10000'],
    ['raising by half a cent', start, { kind: 'raise', to: 400.5 }, 'whole cents'],
    ['raising to NaN', start, { kind: 'raise', to: NaN }, 'whole cents'],
    ['betting into a bet', start, { kind: 'bet', to: 600 }, 'can raise, not bet'],
    ['raising nothing', flop, { kind: 'raise', to: 600 }, 'can bet, not raise'],
    ['raising without the right to', play(createHand(deal([DEEP, 350, DEEP])), 'c 350 c'), { kind: 'raise', to: 900 }, 'may not raise'],
    ['acting after the end', play(start, 'f f'), { kind: 'fold', to: 0 }, 'nobody has to act'],
  ])('refuses %s', (_, state, action, message) => {
    expect(() => act(state, action)).toThrow(message);
  });

  it('leaves the old state untouched', () => {
    const before = JSON.stringify(start);
    act(start, { kind: 'raise', to: 600 });
    expect(JSON.stringify(start)).toBe(before);
  });
});

describe('createHand', () => {
  const good = deal(deep(3));
  it.each([
    ['one player', { ...good, seats: good.seats.slice(0, 1) }, '1 players'],
    ['nine players', { ...good, seats: [...good.seats, ...good.seats, ...good.seats] }, '9 players'],
    ['a button outside the table', { ...good, button: 3 }, 'no seat 3'],
    ['an empty stack', { ...good, seats: good.seats.map((s) => ({ ...s, stack: 0 })) }, 'hero has a stack of 0'],
    ['a fraction of a cent', { ...good, seats: good.seats.map((s) => ({ ...s, stack: 10.5 })) }, 'a stack of 10.5'],
    ['a small blind above the big one', { ...good, sb: 300 }, 'blinds 300/200'],
    ['the same card twice', { ...good, seats: good.seats.map((s) => ({ ...s, hole: good.seats[0].hole })) }, 'dealt twice'],
    ['a card that does not exist', { ...good, runout: [0, 1, 2, 3, 52] as const }, 'cards are not valid'],
  ])('refuses %s', (_, config, message) => {
    expect(() => createHand(config)).toThrow(message);
  });
});
