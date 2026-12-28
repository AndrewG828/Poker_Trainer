/** The coach's numbers: complete, consistent with the rules, and right where the answer is known. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseCards, seededRng } from '@/poker/cards';
import { equities } from '@/poker/equity';
import { act, createHand, legal } from '@/poker/rules';
import { deal, play, playHand, randomAction } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import { Analyst } from './analyst';
import type { Engine } from './engine';
import { testEngine } from './testing';
import type { DecisionFacts, HandFacts, SeatProfile } from './types';

const profilesOf = ({ config }: HandState): SeatProfile[] =>
  config.seats.map(({ id }, seat) => ({ id, style: seat === 0 ? 'human' : 'gto' }));

const isShare = (x: number): boolean => x >= 0 && x <= 1.0001;

describe('Analyst', () => {
  let engine: Engine;
  let coach: Analyst;
  beforeEach(async () => {
    engine = await testEngine('coach');
    coach = new Analyst(engine, () => performance.now());
  });

  const review = (state: HandState, onDecision: (facts: DecisionFacts, done: number, total: number) => void = () => {}): Promise<HandFacts> => {
    coach.see(state, profilesOf(state));
    return coach.review(state, onDecision);
  };

  /** What has to be true of every decision. */
  function checkFacts(d: DecisionFacts, state: HandState): void {
    const place = `${d.spot} on street ${d.street} of ${state.config.id}`;
    const { action, seat } = state.events[d.event] as Extract<HandState['events'][number], { t: 'action' }>;
    expect(seat, place).toBe(0);
    expect(d.options[d.chosen].action, place).toEqual(action);
    expect(d.options.reduce((sum, o) => sum + o.freq, 0), place).toBeCloseTo(1, 3);
    expect(d.options.reduce((sum, o) => sum + o.rangeFreq, 0), place).toBeCloseTo(1, 3);
    for (const o of d.options) {
      expect(Number.isFinite(o.ev) && o.noise >= 0 && isShare(o.freq), place).toBe(true);
      const isRaise = o.action.kind === 'bet' || o.action.kind === 'raise';
      if (!isRaise) expect(o.response, place).toBeNull();
      if (isRaise && o.rangeFreq > 0.01) expect(o.response, `${place}: ${JSON.stringify(o)}`).not.toBeNull();
      if (o.action.kind === 'fold') expect(o.ev, place).toBe(0);
      if (o.response) expect(Object.values(o.response).every(isShare), `${place}: ${JSON.stringify(o.response)}`).toBe(true);
      // Nobody can win more than the pot and what is behind.
      expect(o.ev, place).toBeLessThanOrEqual(d.pot + d.effective * d.opponents + 1);
    }
    const chances = [d.equity, d.rangeEquity, d.nuts.hero, d.nuts.villain, d.rank, d.blockers.value, d.blockers.bluffs];
    expect(chances.every(isShare), `${place}: ${chances}`).toBe(true);
    expect(d.villains.length, place).toBe(d.opponents);
    for (const v of d.villains) {
      expect(v.grid, place).toHaveLength(169);
      expect(v.grid.every(isShare) && isShare(v.width) && isShare(v.beaten) && v.combos > 0, `${place}: seat ${v.seat}`).toBe(true);
      expect(v.classes.length > 0, place).toBe(d.street > 0);
      if (d.street > 0) expect(v.classes.reduce((sum, c) => sum + c.share, 0), place).toBeCloseTo(1, 4);
    }
    expect(d.rangeGrid.every(isShare), place).toBe(true);
    expect(d.strategyGrid, place).toHaveLength(d.options.length);
    expect(d.next === null, place).toBe(d.street === 0 || d.street === 3);
  }

  it('looks at every decision of a heads-up hand', async () => {
    const state = playHand([20_000, 20_000], '500 c | x 340 c | x x | 900 c', { holes: ['Ah Qd', 'Kc Js'], board: 'Qs 7h 2c 5d 9s' });
    const seen: [number, number, number][] = [];
    const facts = await review(state, (d, done, total) => seen.push([d.index, done, total]));
    expect(facts.handId).toBe(state.config.id);
    expect(facts.decisions.map((d) => [d.index, d.street, d.options[d.chosen].action.kind])).toEqual([
      [0, 0, 'raise'],
      [1, 1, 'bet'],
      [2, 2, 'check'],
      [3, 3, 'call'],
    ]);
    expect(seen).toEqual([[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 4, 4]]);
    facts.decisions.forEach((d) => checkFacts(d, state));

    const [open, bet, , call] = facts.decisions;
    expect(open).toMatchObject({ tier: 'multiway', spot: 'open', position: 'BTN', pot: 300, toCall: 100, spr: 0, inPosition: true });
    expect(open.options[open.chosen].freq).toBeGreaterThan(0.5);
    expect(bet).toMatchObject({ tier: 'solver', spot: 'checked-to', pot: 1000, toCall: 0, spr: 19.5, initiative: true, opponents: 1 });
    // Top pair, top kicker is well ahead, and every ace and queen makes it better.
    expect(bet.equity).toBeGreaterThan(0.75);
    expect(bet.villains[0].beaten).toBeGreaterThan(0.85);
    expect(call).toMatchObject({ spot: 'vs-bet', pot: 2580, toCall: 900 });
    expect(call.betFaced).toBeCloseTo(900 / 1680, 5);
    expect(call.bettor).toBe(1);
    expect(call.options.map((o) => o.action.kind)).toContain('raise');
    // Folding top pair to a half-pot bet after a checked turn throws money away.
    expect(call.options[call.chosen].ev).toBeGreaterThan(0);
  });

  it('shows the chances of each street, against ranges and against the real cards', async () => {
    const state = playHand([20_000, 20_000], '500 c | x 340 c | x x | x x', { holes: ['Ah Qd', 'Kc Js'], board: 'Qs 7h 2c 5d 9s' });
    const { luck, allInEv } = await review(state);
    expect(luck.map((p) => [p.street, p.board.length, p.pot])).toEqual([
      [0, 0, 300],
      [1, 3, 1000],
      [2, 4, 1680],
      [3, 5, 1680],
    ]);
    const holes = state.config.seats.map((s) => s.hole);
    for (const { vsCards, vsRange, board } of luck.slice(1)) {
      expect(vsCards).toBeCloseTo(equities(holes, board)[0].equity, 5);
      expect(isShare(vsRange!)).toBe(true);
    }
    expect(luck[0].vsCards).toBeCloseTo(equities(holes, [])[0].equity, 1);
    expect(allInEv).toBeNull();
  });

  it('works out what an all-in was worth on average', async () => {
    const state = playHand([10_000, 10_000], '500 c | x a c', { holes: ['Ah Ad', 'Kc Qc'], board: 'Jc 7c 2h 5d 9s' });
    const { allInEv, decisions } = await review(state);
    const [chance] = equities(state.config.seats.map((s) => s.hole), parseCards('Jc 7c 2h'));
    expect(allInEv).toEqual({ street: 1, equity: expect.closeTo(chance.equity, 5), net: Math.round(chance.equity * 20_000 - 10_000) });
    expect(decisions.map((d) => d.options[d.chosen].allIn)).toEqual([false, true]);
  });

  it('handles tables with several opponents', async () => {
    const state = playHand([20_000, 20_000, 20_000, 20_000], '500 c c c | x x 1000 c f f', { button: 1, board: 'Kh 8d 3s' });
    const { decisions } = await review({ ...state, config: { ...state.config, id: 'four' } });
    expect(decisions.length).toBeGreaterThan(1);
    decisions.forEach((d) => checkFacts(d, state));
    expect(decisions[decisions.length - 1].tier).toBe('multiway');
    expect(decisions[decisions.length - 1].villains.length).toBe(3);
  });

  it('follows three players through all the streets', async () => {
    // The player checks and calls twice on the flop, then one opponent gives up.
    const state = playHand([20_000, 20_000, 20_000], '500 c c | x x 600 c c | x x 1500 f c | x 3000 c', {
      button: 1,
      holes: ['Kc 8c', 'Kd Qh', '6s 6h'],
      board: 'Kh 8d 3s 5c 2h',
    });
    const seen: number[] = [];
    const { decisions, luck } = await review({ ...state, config: { ...state.config, id: 'three' } }, (d) => seen.push(d.index));
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6]);
    decisions.forEach((d) => checkFacts(d, state));
    expect(decisions.map((d) => [d.street, d.spot, d.opponents, d.tier])).toEqual([
      [0, 'squeeze', 2, 'multiway'],
      [1, 'checked-to', 2, 'multiway'],
      [1, 'vs-bet', 2, 'multiway'],
      [2, 'checked-to', 2, 'multiway'],
      [2, 'vs-bet', 1, 'multiway'],
      [3, 'first-to-act', 1, 'solver'],
      [3, 'vs-bet', 1, 'solver'],
    ]);
    // Two pair is far too good to fold on this board, against whatever number of opponents.
    for (const d of decisions.filter((d) => d.toCall > 0 && d.street > 0)) {
      const fold = d.options.find((o) => o.action.kind === 'fold')!;
      const call = d.options.find((o) => o.action.kind === 'call')!;
      expect(fold.freq, d.spot).toBeLessThan(0.02);
      expect(call.ev, d.spot).toBeGreaterThan(0.3 * d.pot);
    }
    expect(luck.map((p) => p.street)).toEqual([0, 1, 2, 3]);
  });

  it('takes twice the work where one of several opponents has bet, even before the player answers', async () => {
    const start = playHand([20_000, 20_000, 20_000], '500 c c | x x 600 c', { button: 1, holes: ['Kc 8c'], board: 'Kh 8d 3s' });
    const before = { ...start, config: { ...start.config, id: 'crowd' } };
    const played = play(before, 'c | x x x | x x 900 f f');
    const work: number[] = [];
    const tell = engine.act.bind(engine);
    vi.spyOn(engine, 'act').mockImplementation((action) => {
      work.push(engine.done);
      tell(action);
    });
    const alone = await review(played);
    expect(work[7]).toBeGreaterThanOrEqual(2);
    expect(work[7]).toBeLessThan(2.1);
    // A check with nothing to call, on the flop and on the turn.
    expect([work[4], work[9]].every((share) => share >= 1 && share < 1.2)).toBe(true);

    coach = new Analyst(engine, () => performance.now());
    work.length = 0;
    coach.see(before, profilesOf(before));
    await vi.waitFor(() => expect(work.length === 7 && engine.done >= 2).toBe(true), { timeout: 10_000 });
    expect(await review(played)).toEqual(alone);
  });

  it('knows good hands from bad ones when two opponents are all in', async () => {
    const lastDecision = async (hole: string): Promise<DecisionFacts> => {
      const state = playHand([20_000, 20_000, 20_000], '500 c c | x x x | x x x | a c f', { holes: [hole], board: 'Kh 8d 3s 5c 2h' });
      const { decisions } = await review({ ...state, config: { ...state.config, id: hole } });
      expect(decisions).toHaveLength(4);
      decisions.forEach((d) => checkFacts(d, state));
      expect(decisions[3]).toMatchObject({ street: 3, spot: 'vs-bet', opponents: 2, pot: 40_500, toCall: 19_500, tier: 'multiway' });
      return decisions[3];
    };
    const optionsOf = ({ options }: DecisionFacts, kind: string) => options.find((o) => o.action.kind === kind)!;
    // The best hand there is wins everything, or shares it: who calls such a bet often has the same.
    const nuts = await lastDecision('6c 4c');
    expect(optionsOf(nuts, 'call').ev).toBeGreaterThan(18_000);
    expect(optionsOf(nuts, 'fold').freq).toBeLessThan(0.001);
    // Queen high beats nobody who puts in all chips against two others.
    const nothing = await lastDecision('Qc Jd');
    expect(optionsOf(nothing, 'call').ev).toBeLessThan(-15_000);
    expect(optionsOf(nothing, 'fold').freq).toBeGreaterThan(0.999);
  });

  it('gives a hint that matches what the review says later', async () => {
    const before = playHand([20_000, 20_000], '500 c | x', { holes: ['Ah Qd', 'Kc Js'], board: 'Qs 7h 2c 5d 9s' });
    coach.see(before, profilesOf(before));
    const hint = await coach.hint(before);
    expect(hint).toMatchObject({ index: 1, event: before.events.length, chosen: -1, spot: 'checked-to', street: 1 });
    const bet = hint.options.find((o) => o.action.kind === 'bet')!.action;
    const after = play(act(before, bet), 'f');
    const { decisions } = await review(after);
    const later = decisions[1];
    expect(later.options.map((o) => o.action)).toEqual(hint.options.map((o) => o.action));
    expect(later.equity).toBeCloseTo(hint.equity, 2);
    later.options.forEach((o, i) => expect(Math.abs(o.ev - hint.options[i].ev), JSON.stringify([o, hint.options[i]])).toBeLessThan(120));
  });

  describe('asked early behind a limp, which no chart knows', () => {
    const before = (id: string): HandState => {
      const played = playHand(Array(6).fill(20_000), 'c f f', { button: 0, holes: ['9h 9d'] });
      return { ...played, config: { ...played.config, id } };
    };

    it('has thought about the decision', async () => {
      let time = 0;
      coach = new Analyst(engine, () => (time += 1000));
      const done: number[] = [];
      const read = engine.facts.bind(engine);
      vi.spyOn(engine, 'facts').mockImplementation((...asked) => {
        done.push(engine.done);
        return read(...asked);
      });
      const hint = await coach.hint(before('early'), profilesOf(before('early')));
      expect(hint.tier).toBe('estimate');
      expect(done.at(-1)).toBeGreaterThanOrEqual(0.2);
      expect(new Set(hint.options.map((o) => o.freq.toFixed(3))).size).toBeGreaterThan(1);
    });

    it('comes from less work on the others, but the review does all of it', async () => {
      const work: number[] = [];
      const tell = engine.act.bind(engine);
      vi.spyOn(engine, 'act').mockImplementation((action) => {
        work.push(engine.done);
        tell(action);
      });
      const state = before('thorough');
      const played = play(state, 'c f x | x x 400 f f');
      const alone = await review(played);
      expect(Math.min(...work.slice(0, 6))).toBeGreaterThanOrEqual(1);

      coach = new Analyst(engine, () => performance.now());
      work.length = 0;
      await coach.hint(state, profilesOf(state));
      expect(Math.min(...work)).toBeLessThan(1);
      work.length = 0;
      expect(await review(played)).toEqual(alone);
      expect(Math.min(...work.slice(0, 6))).toBeGreaterThanOrEqual(1);
    });

    it('leaves no rough work behind if the player acts before it comes', async () => {
      const state = before('hasty');
      const played = play(state, 'f f x');
      const alone = await review(played);
      coach = new Analyst(engine, () => performance.now());
      const hint = coach.hint(state, profilesOf(state));
      const late = review(played);
      await expect(hint).rejects.toThrow('not the player');
      expect(await late).toEqual(alone);
    });
  });

  it('refuses a hint when it is not the player’s turn', async () => {
    const state = playHand([20_000, 20_000], '500');
    await expect(coach.hint(state)).rejects.toThrow('not the player');
  });

  it('reviews a hand after the player has folded, even while the others play on', async () => {
    const start = createHand(deal([20_000, 20_000, 20_000], { button: 0, holes: ['7h 2d'] }));
    const running = play(start, 'f 600 c');
    const early = await review(running);
    expect(early.decisions).toHaveLength(1);
    expect(early.decisions[0].options[early.decisions[0].chosen]).toMatchObject({ action: { kind: 'fold' }, freq: expect.closeTo(1, 1) });
    expect(early.luck.map((p) => p.street)).toEqual([0]);
    const { decisions } = await review(play(running, 'x x | x x | x x'));
    expect(decisions).toEqual(early.decisions);
  });

  it('knows what an unusual size before the flop is worth', async () => {
    // The big blind makes it 11 bb, which is not in the charts, against a stack as deep and one twice as deep.
    const worth = async (hole: string, stack: number, id: string): Promise<{ call: number; raise: number }> => {
      const played = playHand([10_000, stack], '250 1100 f', { button: 1, sb: 50, bb: 100, holes: [hole] });
      const state = { ...played, config: { ...played.config, id } };
      const { decisions } = await review(state);
      expect(decisions).toHaveLength(1);
      checkFacts(decisions[0], state);
      expect(decisions[0]).toMatchObject({ spot: 'vs-open', position: 'BB', pot: 350, toCall: 150 });
      const ev = (kind: string): number => decisions[0].options.find((o) => o.action.kind === kind)!.ev;
      return { call: ev('call'), raise: ev('raise') };
    };
    const aces = await worth('As Ad', 10_000, 'aces');
    expect(aces.raise).toBeGreaterThan(aces.call + 100);
    const suited = await worth('Js Ts', 20_000, 'suited');
    expect(Math.abs(suited.raise - suited.call)).toBeLessThan(60);
    const weak = await worth('Kd 8s', 10_000, 'weak');
    expect(weak.raise).toBeLessThan(weak.call);
  });

  it('gives the same review for the same hand', async () => {
    const state = playHand([20_000, 20_000], '500 c | x 340 f', { holes: ['8h 6d'], board: 'Qs 7h 2c' });
    const first = await review(state);
    coach = new Analyst(engine, () => performance.now());
    expect(await review(state)).toEqual(first);
  });

  it('reviews a hand again when it was played differently', async () => {
    const config = deal([20_000, 20_000], { holes: ['8h 6d'], board: 'Qs 7h 2c' });
    const start = createHand(config);
    const [first, second] = [play(start, '500 c | x 340 f'), play(start, '500 c | x 340 1500 f')];
    expect((await review(first)).decisions).toHaveLength(2);
    expect((await review(second)).decisions.map((d) => d.spot)).toEqual(['open', 'checked-to', 'vs-raise']);
  });

  describe('when hands come quickly', () => {
    const quick = (n: number, line = '500 c | x 340 c | x 900 f'): HandState =>
      play(createHand({ ...deal([20_000, 20_000], { rng: seededRng(n) }), id: `quick ${n}` }), line);

    function start(state: HandState): { readonly facts: Promise<HandFacts>; readonly isUnderWay: Promise<void>; readonly told: DecisionFacts[] } {
      const told: DecisionFacts[] = [];
      let facts!: Promise<HandFacts>;
      const isUnderWay = new Promise<void>((resolve) => {
        facts = review(state, (d) => {
          told.push(d);
          if (d.street > 0) resolve();
        });
      });
      return { facts, isUnderWay, told };
    }

    it('reviews the one on the table first, and then the others in order', async () => {
      const done: string[] = [];
      await Promise.all([1, 2, 3].map((n) => review(quick(n)).then(({ handId }) => done.push(handId))));
      expect(done).toEqual(['quick 3', 'quick 1', 'quick 2']);
    });

    it('gives a hint before it goes on with earlier hands, whose reviews stay the same', async () => {
      const alone: HandFacts[] = [];
      for (const n of [1, 2]) alone.push(await review(quick(n)));
      coach = new Analyst(engine, () => performance.now());

      const first = start(quick(1));
      await first.isUnderWay;
      const second = start(quick(2));
      await second.isUnderWay;
      const now = quick(3, '500 c | x');
      coach.see(now, profilesOf(now));
      const order: string[] = [];
      const [hint, ...reviews] = await Promise.all([
        coach.hint(now).finally(() => order.push('hint')),
        first.facts.finally(() => order.push('first')),
        second.facts.finally(() => order.push('second')),
      ]);
      expect(order).toEqual(['hint', 'first', 'second']);
      expect(hint).toMatchObject({ index: 1, chosen: -1 });
      expect(reviews).toEqual(alone);
    });

    it('finishes every review, even if more hands are half done than the engine can keep', async () => {
      const hands = [1, 2, 3, 4, 5].map((n) => quick(n));
      const reviews: ReturnType<typeof start>[] = [];
      for (const state of hands) {
        reviews.push(start(state));
        await reviews.at(-1)!.isUnderWay;
      }
      const facts = await Promise.all(reviews.map((r) => r.facts));
      expect(reviews.map(({ told }) => told)).toEqual(facts.map(({ decisions }) => decisions));
      coach = new Analyst(engine, () => performance.now());
      for (const [i, state] of hands.entries()) expect(await review(state)).toEqual(facts[i]);
    });

    it('goes on with the others if one of them makes no sense to the engine', async () => {
      const [first, second] = [start(quick(1)), start(quick(2))];
      vi.spyOn(engine, 'facts').mockReturnValueOnce(null);
      await expect(second.facts).rejects.toThrow('does not know this decision');
      expect((await first.facts).decisions).toHaveLength(3);
    });
  });

  it('knows every option of random hands', async () => {
    const rng = seededRng(11);
    for (let n = 0; n < 12; n++) {
      const players = 2 + rng.below(5);
      const stacks = Array.from({ length: players }, () => 20 * (40 + rng.below(1500)));
      let state = createHand({ ...deal(stacks, { rng, button: rng.below(players) }), id: `random ${n}` });
      for (let options = legal(state); options; options = legal(state)) {
        state = act(state, options.fold && rng.unit() < 0.2 ? options.fold : randomAction(options, rng, 0.2));
      }
      const { decisions } = await review(state);
      expect(decisions).toHaveLength(state.events.filter((e) => e.t === 'action' && e.seat === 0).length);
      decisions.forEach((d) => checkFacts(d, state));
    }
  });
});
