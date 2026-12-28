import { describe, expect, it } from 'vitest';
import { classCells, classFromName, classOf, seededRng } from '@/poker/cards';
import { act, createHand, legal } from '@/poker/rules';
import { deal, play, playHand, randomAction, randomConfig, type DealOptions } from '@/poker/testing';
import type { Action, HandState } from '@/poker/types';
import { createMockBrain } from './mock';
import type { BotDecision, BotStyle, Brain, DecisionFacts, HandFacts, ReadFacts, SeatProfile } from './types';

const STYLES: readonly BotStyle[] = ['gto', 'adaptive', 'tag', 'lag', 'nit', 'station', 'maniac'];

const seated = ({ config }: HandState, style: BotStyle = 'gto'): SeatProfile[] =>
  config.seats.map(({ id }, seat) => ({ id, style: seat === 0 ? 'human' : style }));

const total = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
const isAggressive = ({ kind }: Action): boolean => kind === 'bet' || kind === 'raise';
const hintAt = (state: HandState, brain = createMockBrain()): Promise<DecisionFacts> => brain.hint(state);

function expectNumbers(value: unknown, path: string): void {
  if (typeof value === 'number') expect(Number.isFinite(value), `${path} is ${value}`).toBe(true);
  else if (typeof value === 'object' && value !== null)
    for (const [key, part] of Object.entries(value)) expectNumbers(part, `${path}.${key}`);
}

const expectShares = (values: readonly number[]): void => {
  expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...values)).toBeLessThanOrEqual(1 + 1e-6);
};

/** The pot, and whatever the opponents can still add to it. */
function mostToWin({ players, pot }: HandState): number {
  const reach = players[0].bet + players[0].stack;
  return pot + total(players.map((p, seat) => (seat === 0 || p.folded ? 0 : Math.min(p.stack, reach - p.bet))));
}

/** Everything that has to hold for any decision of the hero. */
function expectFacts(facts: DecisionFacts, state: HandState): void {
  const { config, players, street, board, pot } = state;
  expectNumbers(facts, 'facts');
  expect(facts).toMatchObject({ street, board, pot, hole: config.seats[0].hole, bb: config.bb });
  expect(facts).toMatchObject({ stack: players[0].stack, invested: players[0].total });
  // A big blind that is all-in for less asks for no more than it has put in.
  expect(facts.toCall).toBe(Math.min(legal(state)?.toCall ?? 0, Math.max(...players.map((p) => p.total)) - players[0].total));
  expect(facts.effective).toBeGreaterThan(0);
  expect(facts.effective).toBeLessThanOrEqual(facts.stack);

  const rivals = players.filter((p, seat) => seat > 0 && !p.folded);
  expect(facts.tier).toBe(facts.spot === 'vs-limp' ? 'estimate' : rivals.length === 1 ? 'solver' : 'multiway');

  const { options } = facts;
  expect(options.length).toBeGreaterThan(1);
  for (const { action, allIn, ev, noise, response } of options) {
    expect(ev).toBeGreaterThanOrEqual(-facts.effective - 0.01);
    expect(ev).toBeLessThanOrEqual(mostToWin(state) + 0.01);
    expect(() => act(state, action)).not.toThrow();
    // Nobody can make a player fold who is all-in. Before the flop nobody can make everybody fold every time.
    const canFold = isAggressive(action) && rivals.every((p) => p.stack > 0);
    if (response) expect(canFold && (street > 0 || response.fold < 0.995)).toBe(true);
    else expect(canFold && street > 0).toBe(false);
    if (action.kind === 'fold') expect({ ev, noise }).toEqual({ ev: 0, noise: 0 });
    if (response) expectShares(Object.values(response));
    if (response) expect(response.raise + response.fold).toBeLessThanOrEqual(1 + 1e-6);
    if (response && allIn && facts.opponents === 1) expect(response.raise).toBe(0);
  }
  expect(total(options.map((o) => o.freq))).toBeCloseTo(1, 5);
  expect(total(options.map((o) => o.rangeFreq))).toBeCloseTo(1, 4);
  // What is worth more is done at least as often.
  const byValue = [...options].sort((a, b) => b.ev - a.ev || b.freq - a.freq);
  byValue.slice(1).forEach((o, i) => expect(o.freq).toBeLessThanOrEqual(byValue[i].freq + 1e-4));

  expectShares([facts.equity, facts.rangeEquity, facts.nuts.hero, facts.nuts.villain, facts.rank]);
  expectShares([facts.blockers.value, facts.blockers.bluffs]);
  expect(facts.next !== null).toBe(street === 1 || street === 2);
  if (facts.next) expectShares([facts.next.hit, facts.next.danger, facts.next.volatility]);
  if (facts.next) expect(facts.next.outs).toBeCloseTo(facts.next.hit * (50 - board.length), 6);
  expect(facts.bettor >= 0).toBe(facts.betFaced > 0);

  for (const grid of [facts.rangeGrid, ...facts.strategyGrid]) {
    expect(grid).toHaveLength(169);
    expectShares(grid);
  }
  expect(facts.strategyGrid).toHaveLength(options.length);
  const hero = classOf(...facts.hole);
  expect(total(facts.strategyGrid.map((grid) => grid[hero]))).toBeCloseTo(1, 4);

  expectReads(facts, state);
  expect(facts.villains.map((v) => v.seat)).toEqual(players.flatMap((p, seat) => (seat === 0 || p.folded ? [] : [seat])));
  expect(facts.opponents).toBe(facts.villains.length);
  for (const { grid, combos, width, beaten, classes } of facts.villains) {
    expect(grid).toHaveLength(169);
    expectShares([...grid, width, beaten]);
    expect(combos).toBeGreaterThan(0);
    if (street === 0) expect(classes).toEqual([]);
    else {
      expect(total(classes.map((c) => c.share))).toBeCloseTo(1, 6);
      expect(total(classes.map((c) => c.share * c.beaten))).toBeCloseTo(beaten, 6);
    }
  }
}

/** The same decision against people with a style of their own: only where there are some, and option by option. */
function expectReads({ reads, options, villains, offPolicy, effective, toCall }: DecisionFacts, state: HandState): void {
  expect(Boolean(reads)).toBe(offPolicy);
  if (!reads) return;
  expect(reads.players.length).toBeGreaterThan(0);
  for (const { seat, style } of reads.players) {
    expect(villains.map((v) => v.seat)).toContain(seat);
    expect(['gto', 'adaptive']).not.toContain(style);
  }
  expectShares([reads.equity, ...reads.options.map((o) => o.freq)]);
  expect(total(reads.options.map((o) => o.freq))).toBeCloseTo(1, 5);
  expect(reads.options).toHaveLength(options.length);
  reads.options.forEach(({ freq, ev, noise, response }, i) => {
    const usual = options[i];
    expect(noise).toBe(usual.noise);
    expect(ev).toBeGreaterThanOrEqual(-effective - 0.01);
    expect(ev).toBeLessThanOrEqual(mostToWin(state) + 0.01);
    if (usual.action.kind === 'fold') expect({ ev, free: toCall === 0 && freq > 0 }).toEqual({ ev: 0, free: false });
    expect(response !== null).toBe(usual.response !== null);
    if (response) expectShares(Object.values(response));
    if (response) expect(response.raise + response.fold).toBeLessThanOrEqual(1 + 1e-6);
  });
}

function expectDecision({ action, mix, source, lean }: BotDecision, state: HandState, style: SeatProfile['style']): void {
  expect(() => act(state, action)).not.toThrow();
  expect(mix.map((line) => line.action)).toContainEqual(action);
  expect(total(mix.map((line) => line.freq))).toBeCloseTo(1, 9);
  for (const line of mix) {
    expect(line.freq).toBeGreaterThan(0.03);
    expect(() => act(state, line.action)).not.toThrow();
  }
  expect(source).toBe(state.street === 0 ? 'chart' : 'solver');
  // One hand is hardly any evidence, and only adaptive bots care about it.
  expect(lean?.strength ?? 0).toBeLessThan(style === 'adaptive' ? 0.15 : 1e-9);
}

describe('any hand', () => {
  it('is played by the rules, and every decision is explained completely', async () => {
    const rng = seededRng(3);
    const seen = { decisions: 0, streets: new Set<number>(), crowds: new Set<number>() };
    for (let n = 0; n < 18; n++) {
      const config = { ...randomConfig(rng), id: `hand ${n}` };
      const brain = createMockBrain();
      let state = createHand(config);
      const seats = seated(state).map((seat, i) => (i === 0 ? seat : { ...seat, style: STYLES[rng.below(STYLES.length)] }));
      const spots: { readonly state: HandState; readonly hint: DecisionFacts }[] = [];
      brain.sync(state, seats);
      for (let options = legal(state); options; options = legal(state)) {
        let action: Action;
        if (state.toAct === 0) {
          spots.push({ state, hint: await brain.hint(state) });
          const any = randomAction(options, rng, 0.4);
          // With fewer folds the hands last longer.
          action = any.kind === 'fold' && rng.unit() < 0.8 ? (options.check ?? options.call ?? any) : any;
        } else {
          const decision = await brain.decide(state);
          expectDecision(decision, state, seats[state.toAct].style);
          action = decision.action;
        }
        state = act(state, action);
        brain.sync(state, seats);
      }
      const progress: number[] = [];
      const { handId, decisions } = await brain.review(state, (_, done, all) => progress.push(done / all));
      expect(handId).toBe(config.id);
      expect(decisions).toHaveLength(spots.length);
      expect(progress).toEqual(spots.map((_, i) => (i + 1) / spots.length));
      decisions.forEach((facts, i) => {
        const spot = spots[i];
        const { action } = facts.options[facts.chosen];
        expect(facts).toMatchObject({ index: i, event: spot.state.events.length });
        expect(state.events[facts.event]).toMatchObject({ t: 'action', seat: 0, action });
        expectFacts(facts, spot.state);
        // The live hint said the same, unless the hero did something else than it had considered.
        if (spot.hint.options.some((o) => o.action.kind === action.kind && o.action.to === action.to))
          expect(spot.hint).toEqual({ ...facts, chosen: -1 });
        else expectFacts(spot.hint, spot.state);
        seen.decisions++;
        seen.streets.add(facts.street);
        seen.crowds.add(facts.opponents);
      });
    }
    expect(seen.decisions).toBeGreaterThan(30);
    expect([...seen.streets].sort()).toEqual([0, 1, 2, 3]);
    expect(seen.crowds.size).toBeGreaterThan(3);
  }, 120_000);

  it('gets the same answers whatever was asked before', async () => {
    const start = createHand(deal([20000, 20000, 20000], { holes: ['Ah Qh', 'Kd Ks'], board: 'Qc 8h 3h 2s Td' }));
    const line = '600 c c | x x 900 f c | x';
    const busy = createMockBrain();
    await busy.review(play(start, '600 c c | x x 500 c c | x x x | x x x'));
    await busy.decide(play(start, '600 c c | x'));
    const facts = await busy.hint(play(start, line));
    expect(facts).toEqual(await hintAt(play(start, line)));
    const bot = play(start, '600 c c | x x 900');
    expect(await busy.decide(bot)).toEqual(await createMockBrain().decide(bot));
  });

  it('learns nothing about the player from practice', async () => {
    const start = createHand(deal([20000, 20000]));
    const seats = start.config.seats.map(({ id }, i) => ({ id, style: i === 0 ? 'human' : 'adaptive' }) as const);
    const after = async (...counts: boolean[]) => {
      const brain = createMockBrain();
      for (const one of counts) for (const line of ['', '500 c | x', '500 c | x 500 f']) brain.sync(play(start, line), seats, one);
      return brain.tendencies(start.config.seats[0].id);
    };
    expect(await after(false)).toEqual(await after());
    expect(await after(true)).not.toEqual(await after());
    expect(await after(true, false)).toEqual(await after(true));
  });

  it('tells during the hand what the decisions so far were worth', async () => {
    const start = createHand(deal([20000, 20000], { holes: ['Ah Qh'], board: 'Qc 8h 3h 2s Td' }));
    const brain = createMockBrain();
    const whole = await brain.review(play(start, '500 c | x 700 c | x 1500 c | x x'));
    const moments = [
      { line: '500 c', streets: [0, 1] },
      { line: '500 c | x 700', streets: [0, 1] },
      { line: '500 c | x 700 c | x 1500', streets: [0, 1, 2] },
    ];
    for (const [n, { line, streets }] of moments.entries()) {
      const { decisions, luck, allInEv } = await brain.review(play(start, line));
      expect(decisions).toEqual(whole.decisions.slice(0, n + 1));
      expect(luck.map(({ street }) => street)).toEqual(streets);
      expect(allInEv).toBeNull();
    }
  });

  it('answers only the latest question about a hand', async () => {
    const brain = createMockBrain({ delay: 1 });
    const start = createHand(deal([20000, 20000]));
    const early = brain.review(play(start, '500 c'));
    const other = brain.review(playHand([20000, 20000, 20000], '500 f f'));
    const late = brain.review(play(start, '500 c | x x'));
    await expect(early).rejects.toThrow('Asked again.');
    expect((await late).decisions).toHaveLength(2);
    expect((await other).decisions).toHaveLength(1);
    // Later the same question gets an answer again.
    expect((await brain.review(play(start, '500 c'))).decisions).toHaveLength(1);
    // The next question may come up while the last decision of this one is being told.
    const next: Promise<HandFacts>[] = [];
    const told = brain.review(play(start, '500 c'), () => next.push(brain.review(play(start, '500 c | x x'))));
    await expect(told).rejects.toThrow('Asked again.');
    expect((await next[0]).decisions).toHaveLength(2);
  });

  it('is judged without looking at hidden cards', async () => {
    const line = '600 c c | x x 900 c';
    const at = (holes: DealOptions['holes']) => playHand([20000, 20000, 20000], line, { holes, board: 'Qc 8h 3h' });
    const [one, other] = [at(['Ah Qh', '7d 6d', 'Kd Ks']), at(['2c 2d', '9c 4d', 'Kd Ks'])];
    expect((await createMockBrain().decide(one)).mix).toEqual((await createMockBrain().decide(other)).mix);
    const mine = play(createHand(one.config), '600 c c | x x');
    const theirs = play(createHand(deal([20000, 20000, 20000], { holes: ['Ah Qh', 'Js Jd', '5c 5s'], board: 'Qc 8h 3h' })), '600 c c | x x');
    expect(await hintAt(mine)).toEqual(await hintAt(theirs));
  });
});

describe('values', () => {
  it('follow from the win chance and the price on the river', async () => {
    const deals = [
      { hole: 'Ks Qd', board: 'Kc 7d 2s 5h 9c' },
      { hole: 'Jh Th', board: '9h 8c 2h Ad 3s' },
      { hole: '8d 8c', board: 'Qh Jh 8s 4d 4s' },
    ];
    for (const { hole, board } of deals) {
      for (const line of ['500 c | x 400 c | x x | x', '500 c | x x | 700 c | 1500', '500 c | x 400 c | x 1200 c | 3000']) {
        const facts = await hintAt(playHand([20000, 20000], line, { holes: [hole], board }));
        const { pot, toCall, equity, options, villains } = facts;
        expect(facts.street).toBe(3);
        expect(equity).toBeCloseTo(villains[0].beaten, 5);
        for (const { action, allIn, ev, response } of options) {
          if (action.kind === 'check') expect(ev / pot).toBeCloseTo(equity, 5);
          if (action.kind === 'call') expect(ev).toBeCloseTo(equity * (pot + toCall) - toCall, 1);
          if (!response) continue;
          // The hero has nothing in front here, so the size of the bet is what it costs.
          const called = response.equityWhenCalled * (pot + 2 * action.to - toCall) - action.to;
          const plain = response.fold + ((1 - response.fold) * called) / pot;
          if (action.kind === 'bet' || allIn) expect(ev / pot).toBeCloseTo(plain, 3);
          // A raise can be raised again, which costs the hands in between some of their chance.
          else expect(ev / pot).toBeLessThan(plain + 0.001);
        }
      }
    }
  }, 30_000);

  it('stay between what can be lost and what can be won, however little is left behind', async () => {
    const set = { holes: ['8c 8d'], board: '8h 5s 2c' };
    const spots = [
      // An eighth of the pot is left. Checking a set cannot be worth more than the pot and that.
      playHand([4500, 4500], '4000 c | x', { ...set, button: 0 }),
      playHand([4500, 4500], '4000 c |', { ...set, button: 1 }),
      playHand([4500, 4500, 4500], '4000 c c | x', { ...set, button: 1 }),
      // Re-raising a hopeless hand all-in cannot cost more than the stack.
      playHand([1500, 20000, 20000, 20000], '1200 c c', { button: 2, holes: ['7c 2d'] }),
    ];
    for (const spot of spots) {
      const facts = await hintAt(spot);
      for (const { ev } of facts.options) {
        expect(ev).toBeGreaterThanOrEqual(-facts.effective - 0.01);
        expect(ev).toBeLessThanOrEqual(mostToWin(spot) + 0.01);
      }
    }
    // With so little to win later, a set just bets.
    const { options } = await hintAt(spots[0]);
    expect(options[1]).toMatchObject({ action: { kind: 'bet' }, allIn: true });
    expect(options[1].freq).toBeGreaterThan(0.5);
  });

  it('come down to the price when a call leaves next to nothing behind', async () => {
    const facts = await hintAt(playHand([4600, 4600], '4000 c | x 500', { button: 1, holes: ['7c 6d'], board: 'Ah Ks 2c' }));
    const { pot, toCall, equity, options } = facts;
    const call = options.find((o) => o.action.kind === 'call')!;
    expect(toCall / (pot + toCall)).toBeLessThan(equity);
    expect(Math.abs(call.ev - (equity * (pot + toCall) - toCall))).toBeLessThan(0.02 * pot);
  });

  it('never call for a fold when checking is free', async () => {
    // These hands are worth nothing on the river, so folding costs nothing either.
    const deals = [
      { stacks: [20000, 20000], line: '500 c | x x | x x | x f', holes: ['9d 3s'], board: 'Js Tc 6s 2c Ah' },
      { stacks: [20000, 20000, 20000], line: '600 c c | x x x | x x x | x x f', holes: ['8s Jd'], board: '7s Qc 2d Td 6c' },
    ];
    for (const { stacks, line, ...cards } of deals) {
      const folded = playHand(stacks, line, cards);
      const { decisions } = await createMockBrain().review(folded);
      const [fold, ...others] = decisions.at(-1)!.options;
      expect(fold).toMatchObject({ action: { kind: 'fold' }, freq: 0, rangeFreq: 0, ev: 0 });
      // Apart from that nothing changes.
      expect(others).toEqual((await hintAt(playHand(stacks, line.slice(0, -2), cards))).options);
    }
  });

  it('leave no more raises than there are answers', async () => {
    const deals = [
      { line: 'c x | x x | x x | x', holes: ['Ac 5h'], board: '3h 8s Td 9d 9s' },
      { line: '500 c | x x | 700 c | x', holes: ['3s 9d'], board: 'Jd 2s 6s 3h 8s' },
    ];
    for (const { line, ...cards } of deals) {
      const { options } = await hintAt(playHand([20000, 20000], line, cards));
      for (const { response } of options) if (response) expect(response.fold + response.raise).toBeLessThanOrEqual(1);
    }
  });

  it('survive a raising war that no hand would fight', async () => {
    let state = createHand(deal([200_000, 200_000]));
    for (let options = legal(state); options?.raise && state.events.length < 400; options = legal(state)) {
      state = act(state, { kind: 'raise', to: options.raise.min });
    }
    expect(state.toAct).toBe(0);
    expectFacts(await hintAt(state), state);
    const flop = play(state, 'c | x');
    expect(flop).toMatchObject({ street: 1, toAct: 0 });
    expectFacts(await hintAt(flop), flop);
  }, 30_000);

  it('make the best hand never fold and the worst one never call', async () => {
    const line = '500 c | x 400 c | x 1200 c | x a';
    const at = (hole: string) => hintAt(playHand([20000, 20000], line, { button: 1, holes: [hole], board: 'Ah Kh Qh 7c 2d' }));
    const [best, worst] = [await at('Jh Th'), await at('4c 3s')];
    expect(best.options).toHaveLength(2);
    expect(best.options[1]).toMatchObject({ freq: 1, ev: best.pot, allIn: true });
    expect(best).toMatchObject({ equity: 1, rank: 0, nuts: { hero: expect.any(Number) } });
    expect(worst.options[0]).toMatchObject({ action: { kind: 'fold' }, freq: 1 });
    expect(worst.equity).toBeLessThan(0.05);
  });

  it.each([
    ['Ac As', 0.852],
    ['Kd Qd', 0.634],
    ['5h 5c', 0.603],
    ['7c 2d', 0.346],
  ])('start from the real chances of %s against any hand', async (hole, chance) => {
    const facts = await hintAt(createHand(deal([20000, 20000], { holes: [hole] })));
    expect(Math.abs(facts.equity - chance)).toBeLessThan(0.02);
    expect(facts.villains[0].beaten).toBeCloseTo(facts.equity, 5);
    expect(facts.villains[0].width).toBeCloseTo(1, 6);
  });

  it('make people fold more often the bigger a bet is', async () => {
    const folds: number[] = [];
    for (const bet of [300, 750, 2000]) {
      const facts = await hintAt(playHand([20000, 20000], `500 c | x ${bet}`, { button: 1, board: 'Kc 7d 2s' }));
      folds.push(facts.options[0].rangeFreq);
    }
    expect(folds).toEqual([...folds].sort((a, b) => a - b));
    expect(folds[0]).toBeGreaterThan(0.1);
    expect(folds[0]).toBeLessThan(0.35);
    expect(folds[2]).toBeGreaterThan(folds[0] + 0.1);
    expect(folds[2]).toBeLessThan(0.8);
  });

  it('measure both sides against everybody else', async () => {
    // Before anybody has acted all players can have the same hands and meet the same opponents.
    for (const { players, button } of [{ players: 2, button: 0 }, { players: 3, button: 0 }, { players: 5, button: 2 }]) {
      const { nuts, spot } = await hintAt(playHand(Array<number>(players).fill(20000), '', { button }));
      expect(spot).toBe('open');
      expect(nuts.villain).toBeCloseTo(nuts.hero, 6);
    }
  });

  it('see draws, dangers and blockers', async () => {
    const at = (hole: string, board: string) => hintAt(playHand([20000, 20000], '500 c | x', { holes: [hole], board }));
    const flushDraw = await at('6h 5h', 'Kh 9h 2c');
    expect(flushDraw.next?.outs).toBeGreaterThanOrEqual(9);
    const pair = await at('6c 6d', '5h 4s 2h');
    expect(pair.next).toMatchObject({ outs: 0, hit: 0 });
    expect(pair.next?.danger).toBeGreaterThan(0.1);
    const aces = await at('As Ad', 'Ah Kd 7c');
    expect(aces.next?.danger).toBeLessThan(0.02);
    // Holding a king makes top pairs rarer.
    expect((await at('Kc Qs', 'Kh 9d 4c')).blockers.value).toBeGreaterThan(0.1);
  });
});

describe('spots', () => {
  const stacks = [20000, 20000, 20000, 20000];

  it.each([
    [1, '', { spot: 'open', position: 'CO', behind: 3, inPosition: false, bettor: -1, betFaced: 0 }],
    [0, 'f', { spot: 'open', position: 'BTN', behind: 2, inPosition: true }],
    [2, 'f f c', { spot: 'vs-limp', position: 'BB', behind: 0, inPosition: true, toCall: 0, tier: 'estimate' }],
    [0, '600', { spot: 'vs-open', position: 'BTN', behind: 2, bettor: 3, betFaced: 0.8, initiative: false, tier: 'multiway' }],
    [3, '600 c', { spot: 'squeeze', position: 'SB', behind: 1, bettor: 2, inPosition: false }],
    [1, '600 1800 f f', { spot: 'vs-3bet', bettor: 1, betFaced: 0.8, initiative: false, behind: 0, tier: 'solver' }],
    [0, '600 1800 f f 4000', { spot: 'vs-4bet', bettor: 3, inPosition: true }],
    [1, '600 1800 f f 4000 8000', { spot: 'vs-5bet', bettor: 1 }],
    [2, 'f 500 f c', { spot: 'first-to-act', street: 1, pot: 1100, spr: 19500 / 1100, behind: 1, inPosition: false, initiative: false }],
    [0, 'f 500 f c | x', { spot: 'checked-to', behind: 0, inPosition: true, initiative: true }],
    [2, 'f 500 f c | x 550', { spot: 'vs-bet', betFaced: 0.5, bettor: 2, toCall: 550, tier: 'solver' }],
    [2, 'f 500 f c | x 400 1200 3000', { spot: 'vs-raise', bettor: 2, betFaced: 1800 / 3500 }],
    [0, 'f 500 c c | x x', { spot: 'checked-to', opponents: 2, tier: 'multiway' }],
    [0, 'f 500 f c | x x | x', { street: 2, initiative: false, spr: 19500 / 1100 }],
  ])('with the button in seat %i after "%s"', async (button, line, expected) => {
    const { betFaced, spr, ...rest } = expected as Partial<DecisionFacts>;
    const facts = await hintAt(playHand(stacks, line, { button }));
    expect(facts).toMatchObject(rest);
    if (betFaced !== undefined) expect(facts.betFaced).toBeCloseTo(betFaced, 9);
    if (spr !== undefined) expect(facts.spr).toBeCloseTo(spr, 9);
  });

  it('narrow the ranges of those who act', async () => {
    const facts = await hintAt(playHand(stacks, '600 c', { button: 3 }));
    const [raiser, caller, blind] = [2, 3, 1].map((seat) => facts.villains.find((v) => v.seat === seat)!);
    const [aces, worst] = [classFromName('AA'), classFromName('72o')];
    expect(raiser.grid[aces]).toBe(1);
    expect(raiser.grid[worst]).toBeLessThan(0.01);
    expect(raiser.width).toBeGreaterThan(0.15);
    expect(raiser.width).toBeLessThan(0.35);
    expect(caller.width).toBeLessThan(raiser.width);
    // Aces would have raised again.
    expect(caller.grid[aces]).toBeLessThan(0.01);
    expect(blind.grid[worst]).toBe(1);
  });

  it('include what the hero did, however odd it was', async () => {
    const brain = createMockBrain();
    const state = playHand(stacks, 'f 500 f c | x 777 1555 f', { button: 0, holes: ['7c 2d'] });
    const { decisions } = await brain.review(state);
    const [, bet, fold] = decisions;
    expect(bet.options[bet.chosen].action).toEqual({ kind: 'bet', to: 777 });
    expect(bet.options.map((o) => o.action.to)).toEqual([...bet.options.map((o) => o.action.to)].sort((a, b) => a - b));
    expect(fold.options[fold.chosen].action.kind).toBe('fold');
    const free = await brain.review(playHand(stacks, 'f 500 f c | x f', { button: 0 }));
    expect(free.decisions[1].options[0]).toMatchObject({ action: { kind: 'fold' }, freq: 0, ev: 0 });
  });

  it('are only the hero’s to ask about', async () => {
    await expect(hintAt(playHand(stacks, '', { button: 0 }))).rejects.toThrow('not the turn of the hero');
    const over = playHand(stacks, 'f f f', { button: 1 });
    await expect(createMockBrain().decide(over)).rejects.toThrow('Nobody has to act');
  });
});

describe('charts', () => {
  const brain = createMockBrain();
  const at = (cells: readonly number[], name: string): number => cells[classFromName(name)];

  it('exist for every table size and open wider the fewer players are left', async () => {
    const { players, depths } = await brain.chartIndex();
    expect(players).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(depths).toEqual([20, 50, 100, 200]);
    for (const count of players) {
      const played: number[] = [];
      // Everybody from the first player to the button.
      for (let folds = 0; folds < Math.max(1, count - 2); folds++) {
        const node = await brain.chart(count, 100, 'f'.repeat(folds));
        expect(at(node.freq[node.actions.length - 1], 'AA')).toBe(1);
        expect(at(node.freq[0], '72o')).toBe(1);
        played.push(1 - node.total[0]);
      }
      expect(played).toEqual([...played].sort((a, b) => a - b));
      expect(played[0]).toBeGreaterThan(0.1);
    }
  });

  it.each([
    [6, 100, ''],
    [6, 100, 'fffr'],
    [6, 100, 'fffrfr'],
    [6, 100, 'rcfff'],
    [6, 20, 'fffrfa'],
    [2, 100, 'c'],
    [2, 200, 'rrr'],
    [8, 50, 'ffffffr'],
  ])('are complete for %i players with %i big blinds after "%s"', async (players, depth, line) => {
    const node = await brain.chart(players, depth, line);
    expect(node).toMatchObject({ players, depth, line });
    expect(node.position).not.toBeNull();
    expect(new Set(node.actions.map((a) => a.token)).size).toBe(node.actions.length);
    expect(node.actions.map((a) => a.toBb)).toEqual([...node.actions.map((a) => a.toBb)].sort((a, b) => a - b));
    expectNumbers(node, 'chart');
    expect(node.reach).toHaveLength(169);
    for (const { index, combos } of classCells) {
      expect(total(node.freq.map((grid) => grid[index]))).toBeCloseTo(1, 5);
      expect(combos).toBeGreaterThan(0);
    }
    const weights = classCells.map(({ index, combos }) => node.reach[index] * combos);
    node.freq.forEach((grid, i) =>
      expect(node.total[i]).toBeCloseTo(total(grid.map((f, cls) => f * weights[cls])) / total(weights), 5),
    );
    if (node.actions[0].token === 'f') expect(node.ev[0].every((ev) => ev === 0)).toBe(true);
  });

  it('carry the range of a player on to the next decision', async () => {
    const open = await brain.chart(6, 100, 'fff');
    const later = await brain.chart(6, 100, 'fffrfr');
    expect([open.position, later.position]).toEqual(['BTN', 'BTN']);
    const raise = open.freq[open.actions.findIndex((a) => a.token === 'r')];
    later.reach.forEach((reach, cls) => expect(reach).toBeCloseTo(raise[cls], 5));
  });

  it('end where the betting ends', async () => {
    for (const line of ['fffff', 'fffrff', 'fffrfc', 'rccccc']) {
      expect(await brain.chart(6, 100, line)).toMatchObject({ position: null, actions: [], freq: [], ev: [], total: [] });
    }
    await expect(brain.chart(6, 100, 'x')).rejects.toThrow('no chart for the line "x"');
    await expect(brain.chart(6, 100, 'ffffff')).rejects.toThrow('no chart for the line');
    await expect(brain.chart(9, 100, '')).rejects.toThrow('no chart for 9 players');
  });

  it('are what the bots play', async () => {
    const node = await brain.chart(6, 100, 'f');
    for (const hole of ['Ah Kh', 'Qc 8c', '9d 8d', 'As 6s', 'Jh 4c']) {
      const state = playHand(Array(6).fill(20000), 'f', { button: 4, holes: [undefined, undefined, hole] });
      const { mix } = await brain.decide(state);
      const cls = classOf(...state.config.seats[state.toAct].hole);
      const expected = node.actions.flatMap(({ kind, toBb }, i) =>
        node.freq[i][cls] > 0 ? [{ action: { kind, to: toBb * 200 }, freq: expect.closeTo(node.freq[i][cls], 5) }] : [],
      );
      expect(mix).toEqual(expected);
    }
  });
});

describe('tendencies', () => {
  /** The hero defends the big blind and always gives up on the flop. */
  const folded = (n: number): HandState =>
    act(play(createHand({ ...deal([20000, 20000], { button: 1, rng: seededRng(n) }), id: `fold ${n}` }), '500 c | x 330'), { kind: 'fold', to: 0 });

  let lessons: Promise<string> | undefined;

  /** Has seen 25 such hands. */
  async function taught(): Promise<Brain> {
    lessons ??= (() => {
      const brain = createMockBrain();
      for (let n = 0; n < 25; n++) brain.sync(folded(n), seated(folded(n), 'adaptive'));
      return brain.exportMemory();
    })();
    const brain = createMockBrain();
    await brain.importMemory(await lessons);
    return brain;
  }

  it('show what a player does and what balanced play would do', async () => {
    const brain = await taught();
    const all = await brain.tendencies('hero');
    expect(all).toHaveLength(13);
    const [enter, fold, raise] = ['pre.enter', 'flop.fold', 'flop.raise'].map((key) => all.find((t) => t.key === key)!);
    expect(enter).toMatchObject({ observed: 1, chances: 25 });
    expect(fold).toMatchObject({ observed: 1, chances: 25 });
    expect(fold.expected).toBeGreaterThan(0.1);
    expect(fold.expected).toBeLessThan(0.6);
    expect(fold.lean).toBeGreaterThan(0.5);
    expect(raise).toMatchObject({ observed: 0, chances: 25 });
    expect(all.find((t) => t.key === 'river.bet')).toEqual({ key: 'river.bet', observed: 0, expected: 0, chances: 0, lean: 0 });
    // Bots that play in a balanced way have no habits.
    expect((await brain.tendencies('bot-1')).every((t) => t.chances === 0)).toBe(true);
  }, 30_000);

  it('make adaptive bots bluff those who fold too much', async () => {
    const brain = await taught();
    const spot = play(createHand({ ...deal([20000, 20000], { button: 1, holes: [undefined, 'Qh Jc'], board: 'Kc 7d 2s' }), id: 'spot' }), '500 c | x');
    brain.sync(spot, seated(spot, 'adaptive'));
    const leaning = await brain.decide(spot);
    expect(leaning.lean).toEqual({ key: 'flop.fold', strength: expect.any(Number) });
    brain.setExploit(0);
    const balanced = await brain.decide(spot);
    expect(balanced.lean).toBeNull();
    const bets = ({ mix }: BotDecision): number => total(mix.filter((m) => isAggressive(m.action)).map((m) => m.freq));
    expect(bets(leaning)).toBeGreaterThan(bets(balanced) + 0.2);
    expect(balanced).toEqual(await createMockBrain().decide(spot));
  }, 30_000);

  it('count every action once', async () => {
    const [step, once, twice] = [createMockBrain(), createMockBrain(), createMockBrain()];
    const end = folded(1);
    let state = createHand(end.config);
    for (const e of end.events) {
      if (e.t !== 'action') continue;
      state = act(state, e.action);
      step.sync(state, seated(state));
    }
    once.sync(end, seated(end));
    for (const hand of [end, folded(2), end, createHand(end.config), end]) twice.sync(hand, seated(hand));
    expect(await step.exportMemory()).toBe(await once.exportMemory());
    expect((await twice.tendencies('hero')).find((t) => t.key === 'flop.fold')?.chances).toBe(2);
  });

  it('survive a backup', async () => {
    const brain = await taught();
    const copy = createMockBrain();
    await copy.importMemory(await brain.exportMemory());
    expect(await copy.tendencies('hero')).toEqual(await brain.tendencies('hero'));
    for (const broken of ['{', '[]', '{"version":1}', '{"version":1,"players":{"hero":{"flop.fold":{"chances":-1}}}}'])
      await expect(copy.importMemory(broken)).rejects.toThrow();
    expect(await copy.tendencies('hero')).toEqual(await brain.tendencies('hero'));
  });
});

describe('styles', () => {
  /** How often a style enters the pot, and how often with a raise, over many hands as first or second player to act. */
  async function habitsOf(style: BotStyle): Promise<{ readonly enters: number; readonly raises: number }> {
    const brain = createMockBrain();
    const counted = { enters: 0, raises: 0 };
    const hands = 150;
    for (let n = 0; n < hands; n++) {
      const start = createHand({ ...deal(Array(6).fill(20000), { button: 3, rng: seededRng(n) }), id: `${n}` });
      const spot = n % 2 === 0 ? play(start, 'f') : play(start, '500');
      brain.sync(spot, seated(spot, style));
      const { mix } = await brain.decide(spot);
      counted.enters += total(mix.filter((m) => m.action.kind !== 'fold').map((m) => m.freq)) / hands;
      counted.raises += total(mix.filter((m) => isAggressive(m.action)).map((m) => m.freq)) / hands;
    }
    return counted;
  }

  it('can be told apart', async () => {
    const [nit, tag, gto, lag, maniac, station] = await Promise.all(
      (['nit', 'tag', 'gto', 'lag', 'maniac', 'station'] as const).map(habitsOf),
    );
    const enters = [nit, tag, gto, lag, maniac].map((s) => s.enters);
    expect(enters).toEqual([...enters].sort((a, b) => a - b));
    expect(maniac.raises).toBeGreaterThan(2 * gto.raises);
    expect(station.enters).toBeGreaterThan(1.5 * gto.enters);
    expect(station.raises).toBeLessThan(gto.raises);
    expect(nit.enters).toBeLessThan(0.7 * gto.enters);
  }, 30_000);

  it('are reported when the hero plays against them', async () => {
    const spot = playHand([20000, 20000], '');
    for (const style of STYLES) {
      const brain = createMockBrain();
      brain.sync(spot, seated(spot, style));
      const { offPolicy, reads } = await brain.hint(spot);
      expect(offPolicy).toBe(style !== 'gto' && style !== 'adaptive');
      expect(reads?.players ?? []).toEqual(offPolicy ? [{ seat: 1, style }] : []);
    }
  });

  /** The balanced decision of the hero and the same one against people of this style. */
  async function readAgainst(spot: HandState, style: BotStyle): Promise<{ readonly facts: DecisionFacts; readonly reads: ReadFacts }> {
    const brain = createMockBrain();
    brain.sync(spot, seated(spot, style));
    const facts = await brain.hint(spot);
    return { facts, reads: facts.reads! };
  }

  it('show in how people answer a bet', async () => {
    const top = { holes: ['Kd 8h'], board: 'Kh 9c 4s 2d 6s' };
    const turn = playHand([20000, 20000], '500 c | x 330 c | x', top);
    const river = playHand([20000, 20000], '500 c | x 330 c | x x | x', top);
    const button = playHand([20000, 20000, 20000], '', { button: 0, ...top });
    for (const [spot, givesUp, stays] of [[river, 'nit', 'station'], [turn, 'nit', 'maniac'], [button, 'nit', 'maniac']] as const) {
      for (const [style, direction] of [[givesUp, 1], [stays, -1]] as const) {
        const { facts, reads } = await readAgainst(spot, style);
        const bets = facts.options.flatMap(({ response }, i) => (response ? [{ usual: response, real: reads.options[i].response! }] : []));
        expect(bets.length).toBeGreaterThan(0);
        for (const { usual, real } of bets) {
          expect(Math.sign(real.fold - usual.fold)).toBe(direction);
          if (style === 'nit') expect(real.equityWhenCalled).toBeLessThan(usual.equityWhenCalled);
        }
      }
    }
  });

  it('never make anybody fold the best hand', async () => {
    // Somebody who has bet three times and loves to fold, and the hero raises all-in.
    const spot = playHand([20000, 20000], '500 c | x 330 c | x 1200 c | x 2700', { button: 1, holes: ['9d 8d'], board: 'Kh 9c 4s 2d 6s' });
    const { facts, reads } = await readAgainst(spot, 'nit');
    const jam = facts.options.findIndex((o) => o.allIn && isAggressive(o.action));
    expect(reads.options[jam].response!.fold).toBeGreaterThan(facts.options[jam].response!.fold);
    expect(reads.options[jam].response!.fold).toBeLessThan(0.95);
  });

  it('show in what a bet means', async () => {
    const bluffCatcher = playHand([20000, 20000], '500 c | x 330 c | x 1200 c | x 2700', { button: 1, holes: ['9d 8d'], board: 'Kh 9c 4s 2d 6s' });
    const [tight, loose] = [await readAgainst(bluffCatcher, 'nit'), await readAgainst(bluffCatcher, 'maniac')];
    expect(tight.reads.equity).toBeLessThan(tight.facts.equity - 0.05);
    expect(loose.reads.equity).toBeGreaterThan(loose.facts.equity + 0.05);
    const call = tight.facts.options.findIndex((o) => o.action.kind === 'call');
    expect([tight, loose].map(({ reads }) => reads.options[call].freq)).toEqual([0, 1]);
    // Only the showdown can follow, so the win chance and the price settle what a call is worth.
    for (const { facts: { pot, toCall }, reads } of [tight, loose])
      expect(reads.options[call].ev).toBeCloseTo(reads.equity * (pot + toCall) - toCall, 0);
  });

  it('do not show in those who play balanced', async () => {
    const spot = playHand([20000, 20000, 20000], '500 c c | x x', { button: 0, holes: ['Ks Jd'], board: 'Kh 9c 4s' });
    const at = (styles: readonly BotStyle[]): Promise<DecisionFacts> => {
      const brain = createMockBrain();
      brain.sync(spot, seated(spot).map((seat, i) => (i === 0 ? seat : { ...seat, style: styles[i - 1] })));
      return brain.hint(spot);
    };
    const [balanced, mixed] = [await at(['gto', 'adaptive']), await at(['gto', 'station'])];
    expect(balanced.reads).toBeUndefined();
    expect(mixed.reads?.players).toEqual([{ seat: 2, style: 'station' }]);
    // The balanced view of the decision does not change with the people.
    const { reads, offPolicy, villains, ...rest } = mixed;
    expect(rest).toEqual(Object.fromEntries(Object.entries(balanced).filter(([key]) => key in rest)));
    expect([reads !== undefined, offPolicy, villains.length]).toEqual([true, true, 2]);
  });
});

describe('hindsight', () => {
  it('values an all-in by its chances', async () => {
    const holes = ['As Ah', 'Kd Kc'];
    const { allInEv, luck } = await createMockBrain().review(playHand([10000, 10000], 'a c', { holes, board: 'Ks 7d 2c 9h 3s' }));
    expect(allInEv).toMatchObject({ street: 0 });
    expect(Math.abs(allInEv!.equity - 0.8255)).toBeLessThan(0.02);
    expect(allInEv!.net).toBe(Math.round(allInEv!.equity * 20000 - 10000));
    expect(luck.map((p) => p.street)).toEqual([0, 1, 2, 3]);
    expect(luck.map((p) => p.pot)).toEqual([300, 20000, 20000, 20000]);
    expect(luck.map((p) => p.board.length)).toEqual([0, 3, 4, 5]);
    expect(luck[1].vsCards).toBeLessThan(0.1);
    expect(luck[3]).toMatchObject({ vsCards: 0 });
    // Against everything a caller can have, aces are still well ahead.
    expect(luck[3].vsRange).toBeGreaterThan(0.6);
  });

  it('counts only the pots the hero can win', async () => {
    const holes = ['Ac Ad', 'Kc Kd', 'Qc Qd'];
    const state = playHand([1000, 5000, 5000], '1000 5000 c', { button: 0, holes, board: '9h 8h 3s 2c 4d' });
    const { allInEv } = await createMockBrain().review(state);
    expect(allInEv!.net).toBe(Math.round(allInEv!.equity * 3000 - 1000));
    expect(allInEv!.equity).toBeGreaterThan(0.6);
    expect(allInEv!.equity).toBeLessThan(0.72);
  });

  it('leaves out what nobody called', async () => {
    const state = playHand([5000, 1000, 5000], 'a c f', { button: 0, holes: ['Ac Ad', 'Kc Kd'], board: '9h 8h 3s 2c 4d' });
    const { allInEv } = await createMockBrain().review(state);
    // Two stacks of 1000 and the big blind.
    expect(allInEv!.net).toBe(Math.round(allInEv!.equity * 2200 - 1000));
  });

  it('stops where the hero is out or alone', async () => {
    const brain = createMockBrain();
    const stacks = [20000, 20000, 20000];
    const streets = async (line: string) => {
      const { luck, allInEv } = await brain.review(playHand(stacks, line));
      expect(allInEv).toBeNull();
      return luck.map((p) => p.street);
    };
    expect(await streets('f 600 c | x x | x x | x x')).toEqual([0]);
    expect(await streets('600 f f')).toEqual([0]);
    expect(await streets('600 c f | x 500 c | x 500 f')).toEqual([0, 1, 2]);
    expect(await streets('600 c f | x x | x x | x x')).toEqual([0, 1, 2, 3]);
  });

  it('works while a hand is still going on', async () => {
    const { decisions, luck } = await createMockBrain().review(playHand([20000, 20000], '500 c | x'));
    expect(decisions).toHaveLength(1);
    expect(luck.map((p) => p.street)).toEqual([0, 1]);
  });
});

describe('the brain itself', () => {
  it('reports how far it has loaded', async () => {
    const steps: number[] = [];
    let isReady = false;
    await createMockBrain().init(({ ready, progress, error }) => {
      expect(error).toBeNull();
      steps.push(progress);
      isReady = ready;
    });
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(steps.at(-1)).toBe(1);
    expect(isReady).toBe(true);
  });

  it('can pretend to think', async () => {
    const start = performance.now();
    const { ms } = await createMockBrain({ delay: 40 }).decide(playHand([20000, 20000], ''));
    expect(ms).toBe(40);
    expect(performance.now() - start).toBeGreaterThanOrEqual(39);
  });

  it('knows the chances when all cards are open', async () => {
    const { config } = createHand(deal([20000, 20000], { holes: ['Ah Kh', 'Qs Qd'], board: 'Qh Jh 2c' }));
    const [mine, theirs] = await createMockBrain().equity(config.seats.map((s) => s.hole), config.runout.slice(0, 3));
    expect(mine.equity + theirs.equity).toBeCloseTo(1, 9);
    expect(mine.equity).toBeGreaterThan(0.3);
    expect(mine.equity).toBeLessThan(0.45);
  });

  it('forgets everything in the end', async () => {
    const brain = createMockBrain();
    const state = playHand([20000, 20000], '500 f', { button: 1 });
    brain.sync(state, seated(state));
    expect((await brain.tendencies('hero')).some((t) => t.chances > 0)).toBe(true);
    brain.dispose();
    expect((await brain.tendencies('hero')).every((t) => t.chances === 0)).toBe(true);
  });
});
