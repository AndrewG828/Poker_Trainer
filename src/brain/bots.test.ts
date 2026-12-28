/** Bots at real tables: they always have a legal answer, learn from what they see, and only once. */
import { beforeEach, describe, expect, it } from 'vitest';
import { parseCards, seededRng } from '@/poker/cards';
import { act, createHand, legal } from '@/poker/rules';
import { deal, play, playHand, randomAction } from '@/poker/testing';
import type { HandConfig, HandState } from '@/poker/types';
import { Bots, OVERTAKEN, TENDENCY_KEYS } from './bots';
import type { Engine } from './engine';
import { publicPart } from './hand';
import { SLICE_MS } from './loop';
import { hastyClock, testEngine } from './testing';
import type { BotDecision, BotStyle, SeatProfile } from './types';

const STYLES: readonly BotStyle[] = ['gto', 'adaptive', 'tag', 'lag', 'nit', 'station', 'maniac'];
const HERO: SeatProfile = { id: 'hero', style: 'human' };

const profilesOf = ({ seats }: HandConfig, style: (seat: number) => BotStyle = () => 'gto'): SeatProfile[] =>
  seats.map(({ id }, seat) => (seat === 0 ? HERO : { id, style: style(seat) }));

describe('Bots', () => {
  let engine: Engine;
  let bots: Bots;
  const rng = seededRng(5);

  beforeEach(async () => {
    engine = await testEngine('bots');
    bots = new Bots(engine, hastyClock(20, () => rng.unit()));
  });

  const ask = (state: HandState, seats: readonly SeatProfile[]): Promise<BotDecision> =>
    bots.decide(publicPart(state, seats), state.config.seats[state.toAct].hole);

  /** Plays a hand in which the player does random things. */
  async function finish(state: HandState, seats: readonly SeatProfile[]): Promise<HandState> {
    let now = state;
    bots.see(publicPart(now, seats));
    while (!now.over) {
      const { action } = now.toAct === 0 ? { action: randomAction(legal(now)!, rng, 0.3) } : await ask(now, seats);
      // Throws if the bot tries something it may not do.
      now = act(now, action);
      bots.see(publicPart(now, seats));
    }
    return now;
  }

  it.each([2, 3, 4, 5, 6, 7, 8])('plays legal poker at a table for %i', async (players) => {
    for (let n = 0; n < 6; n++) {
      const stacks = Array.from({ length: players }, () => 20 * (5 + rng.below(1500)));
      const config = { ...deal(stacks, { rng, button: rng.below(players) }), id: `hand ${players}-${n}` };
      const over = await finish(createHand(config), profilesOf(config, (seat) => STYLES[(seat + n) % STYLES.length]));
      expect(over.players.reduce((sum, p) => sum + p.stack, 0)).toBe(stacks.reduce((a, b) => a + b, 0));
    }
  });

  it('gives the whole strategy along with the action', async () => {
    const state = playHand([20_000, 20_000, 20_000], '', { button: 1, holes: [, 'As Ad'] });
    const { action, mix, source, lean } = await ask(state, profilesOf(state.config));
    expect(mix.reduce((sum, m) => sum + m.freq, 0)).toBeCloseTo(1, 5);
    expect(mix.some((m) => m.action.kind === action.kind && m.action.to === action.to)).toBe(true);
    expect(action.kind).toBe('raise');
    expect(source).toBe('chart');
    expect(lean).toBeNull();
  });

  it('has an answer for cards that should never be there', async () => {
    // Seven-deuce after a big re-raise, and then again on the river.
    const state = playHand([20_000, 20_000], '500 2200 5000 c | x 3000', { holes: [, '7s 2d'], board: 'Ah Kh Qh' });
    const { action, source } = await ask(state, profilesOf(state.config));
    expect(source).toBe('solver');
    expect(action.kind).toBe('fold');
  });

  it('only answers the latest question', async () => {
    const state = playHand([20_000, 20_000, 20_000], '', { button: 1 });
    const seats = profilesOf(state.config);
    const [first, second] = [ask(state, seats), ask(state, seats)];
    await expect(first).rejects.toThrow(OVERTAKEN);
    await expect(second).resolves.toBeTruthy();
  });

  it('is told nothing that is still hidden', () => {
    const state = playHand([20_000, 20_000], '500 c', { holes: ['Ah Kd', 'Qs Js'], board: 'Kh 7c 2d 9s 9c' });
    const hand = publicPart(state, profilesOf(state.config));
    expect(hand.moves[hand.moves.length - 1]).toEqual({ cards: parseCards('Kh 7c 2d') });
    const text = JSON.stringify(hand);
    expect(text).not.toContain('hole');
    expect(text).not.toContain('runout');
    // The same with other hidden cards.
    const other = playHand([20_000, 20_000], '500 c', { holes: ['2h 3d', '4s 5s'], board: 'Kh 7c 2d As Ac' });
    expect(publicPart(other, profilesOf(other.config))).toEqual(hand);
  });

  describe('memory', () => {
    const chances = (key: string): number => bots.tendencies('hero').find((t) => t.key === key)?.chances ?? 0;

    it('starts empty and grows with every hand', async () => {
      expect(bots.tendencies('hero')).toEqual([]);
      for (let n = 1; n <= 3; n++) {
        const state = createHand({ ...deal([20_000, 20_000, 20_000], { rng }), id: `hand ${n}` });
        const over = play(state, 'f 600 f');
        bots.see(publicPart(over, profilesOf(over.config)));
        await bots.save();
        expect(bots.tendencies('hero').map((t) => t.key)).toEqual(TENDENCY_KEYS);
        expect(chances('pre.enter')).toBe(n);
      }
      const [enter] = bots.tendencies('hero');
      expect(enter.observed).toBeLessThan(enter.expected);
    });

    it('does not count a hand twice when it is played again', async () => {
      const config = { ...deal([20_000, 20_000]), id: 'again' };
      const seats = profilesOf(config);
      const start = createHand(config);
      const over = play(start, '500 c | x 500 f');
      bots.see(publicPart(over, seats));
      await bots.save();
      expect(chances('pre.enter')).toBe(1);
      expect(chances('flop.bet')).toBe(1);
      // Practice from the flop on, with another idea.
      const other = play(start, '500 c | x x | x 500');
      bots.see(publicPart(play(start, '500 c | x'), seats));
      bots.see(publicPart(other, seats));
      await bots.save();
      expect(chances('flop.bet')).toBe(1);
      expect(chances('turn.bet')).toBe(0);
      // The next hand counts again.
      bots.see(publicPart(play(createHand({ ...config, id: 'next' }), '500 f'), seats));
      await bots.save();
      expect(chances('pre.enter')).toBe(2);
    });

    it('does not count what is only practice, whether the hand is known or not', async () => {
      const config = { ...deal([20_000, 20_000]), id: 'practice' };
      const seats = profilesOf(config);
      const start = createHand(config);
      for (const line of ['', '500 c | x', '500 c | x x | x 500', '500 c | x 500 f']) {
        bots.see(publicPart(play(start, line), seats, false));
        await bots.save();
      }
      expect(bots.tendencies('hero')).toEqual([]);
      bots.see(publicPart(play(createHand({ ...config, id: 'next' }), '500 f'), seats));
      await bots.save();
      expect(chances('pre.enter')).toBe(1);
    });

    it('survives being saved and loaded', async () => {
      const over = playHand([20_000, 20_000], '500 c | x 500 f');
      bots.see(publicPart(over, profilesOf(over.config)));
      const saved = await bots.save();
      const before = bots.tendencies('hero');
      const other = await testEngine('bots');
      other.loadMemory(saved);
      expect(new Bots(other, hastyClock(20, () => 0.5)).tendencies('hero')).toEqual(before);
    });

    it('makes adaptive bots lean on a habit, and balanced ones not', async () => {
      // Somebody who gives up on every flop.
      for (let n = 0; n < 60; n++) {
        const config = { ...deal([20_000, 20_000], { rng, button: 1 }), id: `fold ${n}` };
        bots.see(publicPart(play(createHand(config), '500 c | x 500 f'), profilesOf(config)));
        await bots.save();
      }
      const fold = bots.tendencies('hero').find((t) => t.key === 'flop.fold')!;
      expect(fold.observed).toBe(1);
      expect(fold.lean).toBeGreaterThan(0.5);
      // Only as far as they are allowed to use it.
      expect(bots.tendencies('hero', 0.5).find((t) => t.key === 'flop.fold')!.lean).toBeCloseTo(fold.lean / 2, 6);
      // Nothing at all on a flop that is hard to hit. This one has to be worked out properly.
      const state = playHand([20_000, 20_000], '500 c | x', { button: 1, holes: [, '8c 6d'], board: 'Ks Kd 2h' });
      const saved = await bots.save();
      const askWith = async (style: BotStyle): Promise<BotDecision> => {
        const careful = await testEngine('bots', 1);
        careful.loadMemory(saved);
        bots = new Bots(careful, { now: () => performance.now() / 20, random: () => rng.unit() });
        return ask(state, profilesOf(state.config, () => style));
      };
      const [balanced, adaptive] = [await askWith('gto'), await askWith('adaptive')];
      expect(balanced.lean).toBeNull();
      expect(adaptive.lean).toMatchObject({ key: 'flop.fold' });
      const bets = ({ mix }: BotDecision): number => mix.reduce((sum, m) => sum + (m.action.kind === 'bet' ? m.freq : 0), 0);
      expect(bets(adaptive)).toBeGreaterThan(0.85);
      // Balanced play bets nearly always as well. The rest is noise.
      expect(bets(adaptive)).toBeGreaterThanOrEqual(bets(balanced) - 0.12);
    });
  });

  it('starts over when the hand is not the one it knows', async () => {
    const config = deal([20_000, 20_000], { holes: ['Ah Kd', 'Qs Js'], board: 'Kh 7c 2d 9s 9c' });
    const seats = profilesOf(config);
    const first = play(createHand(config), '500 c | x 500 c | x');
    bots.see(publicPart(first, seats));
    await bots.save();
    // Back to the flop, where the big blind now has another decision.
    const earlier = play(createHand(config), '500 c');
    const { action } = await ask(earlier, seats);
    expect(['check', 'bet']).toContain(action.kind);
    expect(engine.legal()?.pot).toBe(1000);
  });

  it('is quick to catch up with a long hand, however slow the device', async () => {
    // As after a reload on the river.
    const state = playHand([20_000, 20_000, 20_000], '500 c c | x x 500 c c | x x 1500 c c | x', { button: 0 });
    expect(publicPart(state, []).moves).toHaveLength(17);
    engine = await testEngine('bots', 100);
    const clock = hastyClock(SLICE_MS, () => 0.5);
    bots = new Bots(engine, clock);
    const started = clock.now();
    await ask(state, profilesOf(state.config));
    // Four seconds for the past and one for the decision.
    expect(clock.now() - started).toBeLessThan(6000);
  });

  it('thinks before it acts, however long it took to catch up', async () => {
    const state = playHand([20_000, 20_000, 20_000], '500 c c | x x 500 c c | x x 1500 c c |', { button: 0 });
    engine = await testEngine('bots', 100);
    const clock = hastyClock(SLICE_MS, () => 0.5);
    bots = new Bots(engine, clock);
    const started = clock.now();
    const { ms } = await ask(state, profilesOf(state.config));
    expect(engine.iterations).toBeGreaterThan(0);
    expect(ms).toBeGreaterThan(1000);
    expect(clock.now() - started).toBeLessThan(6000);
  });

  it('hurries once the player has folded', async () => {
    const watched = playHand([20_000, 20_000, 20_000], '500 c c | x', { button: 0, board: 'Kh 7c 2d' });
    const alone = playHand([20_000, 20_000, 20_000], 'f 600 c | x', { button: 0, board: 'Kh 7c 2d' });
    const time = async (state: HandState): Promise<number> => (await ask(state, profilesOf(state.config))).ms;
    engine = await testEngine('bots', 100);
    bots = new Bots(engine, hastyClock(SLICE_MS, () => 0.5));
    const slow = await time(watched);
    const quick = await time({ ...alone, config: { ...alone.config, id: 'alone' } });
    expect(slow).toBeGreaterThan(990);
    expect(quick).toBeLessThan(0.6 * slow);
  });
});
