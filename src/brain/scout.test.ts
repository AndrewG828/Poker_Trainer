/** Advice against people whose habits are known: complete, next to the balanced numbers, and different in the right places. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { seededRng } from '@/poker/cards';
import { act, createHand, legal } from '@/poker/rules';
import { deal, playHand, randomAction } from '@/poker/testing';
import type { Action, HandState } from '@/poker/types';
import { Analyst } from './analyst';
import type { Engine, RawFacts } from './engine';
import { CoachHost } from './host';
import { readFacts, Scout, strangersAt } from './scout';
import { testAssets, testEngine } from './testing';
import type { DecisionFacts, ReadFacts, SeatProfile } from './types';

type Style = SeatProfile['style'];

const profilesOf = ({ config }: HandState, styles: readonly Style[]): SeatProfile[] =>
  config.seats.map(({ id }, seat) => ({ id, style: seat === 0 ? 'human' : styles[(seat - 1) % styles.length] }));

const clock = (): number => performance.now();

/** The player's decisions, as events of the hand. */
const decisionsOf = ({ events }: HandState): number[] => events.flatMap((e, i) => (e.t === 'action' && e.seat === 0 ? [i] : []));

describe('Scout', () => {
  let engine: Engine;
  let coach: Engine;
  beforeAll(async () => {
    [engine, coach] = await Promise.all([testEngine('scout'), testEngine('coach')]);
  });

  /** Every decision of a hand with both opinions. */
  async function readAll(state: HandState, styles: readonly Style[]): Promise<{ facts: DecisionFacts; reads: ReadFacts | null }[]> {
    const seats = profilesOf(state, styles);
    const scout = new Scout(engine, clock);
    const { decisions } = await new Analyst(coach, clock).review(state, () => {});
    return Promise.all(
      decisions.map(async (facts) => {
        const raw = await scout.read(state, seats, facts.event);
        return { facts, reads: raw && readFacts(facts, raw, strangersAt(state, seats, facts.event)) };
      }),
    );
  }

  it.each([2, 3, 6])('has numbers for everything the coach looks at, with %i players', async (players) => {
    const rng = seededRng(players);
    let count = 0;
    for (let i = 0; i < 8; i++) {
      let state = createHand(deal(Array.from({ length: players }, () => 10_000), { rng, button: i % players }));
      for (let options = legal(state); options; options = legal(state)) state = act(state, randomAction(options, rng, 0.35));
      for (const { facts, reads } of await readAll(state, ['station', 'maniac', 'nit', 'lag', 'tag'])) {
        const place = `hand ${i}, ${facts.spot} on street ${facts.street}`;
        count++;
        expect(reads, place).not.toBeNull();
        const { options, equity } = reads!;
        expect(options, place).toHaveLength(facts.options.length);
        expect(options.reduce((sum, o) => sum + o.freq, 0), place).toBeCloseTo(1, 3);
        expect(equity >= 0 && equity <= 1, place).toBe(true);
        options.forEach((o, k) => {
          expect(Number.isFinite(o.ev) && o.noise >= 0, place).toBe(true);
          expect(o.response === null, place).toBe(facts.options[k].response === null);
          if (facts.options[k].action.kind === 'fold') expect(o.ev, place).toBe(0);
        });
      }
    }
    expect(count).toBeGreaterThan(8);
  }, 60_000);

  it('compares bet sizes if the lists differ', () => {
    const list = (...options: readonly (readonly [Action['kind'], number, number, number])[]): RawFacts['options'] =>
      options.map(([kind, to, freq, ev]) => ({ action: { kind, to }, freq, ev, noise: 1, rangeFreq: freq, response: null }));
    const options = list(['check', 0, 0, 10], ['bet', 400, 0, 0], ['bet', 800, 0, 0], ['bet', 1600, 0, 0]).map((o) => ({ ...o, allIn: false }));
    const raw = { equity: 0.4, options: list(['check', 0, 0.2, 10], ['bet', 600, 0.3, 30], ['bet', 1200, 0.5, 50]) } as unknown as RawFacts;
    const on = (street: number, opponents = 1) => readFacts({ options, pot: 200, street, opponents } as unknown as DecisionFacts, raw, [])!;
    const { options: found, equity } = on(1);
    expect(equity).toBe(0.4);
    // Both sizes count for the one above, which is a little closer.
    expect(found.map((o) => o.freq)).toEqual([0.2, 0, 0.3, 0.5].map((x) => expect.closeTo(x, 6)));
    // No value is more exact than 1.5% of the pot, and on the river 3%, or twice that with several opponents.
    expect(found[0]).toMatchObject({ ev: 10, noise: 3 });
    expect(on(3).options[0]).toMatchObject({ ev: 10, noise: 6 });
    expect([1, 2, 3].map((street) => on(street, 2).options[0].noise)).toEqual([3, 8, 12]);
    expect(found[1].ev).toBe(30);
    expect(found[2].ev > 30 && found[2].ev < 50, `${found[2].ev}`).toBe(true);
    expect(found[3]).toMatchObject({ ev: 50, noise: 5 });
    // A call cannot be compared with anything else.
    const call = { options: [{ action: { kind: 'call', to: 200 } }], pot: 200, street: 1, opponents: 1 } as unknown as DecisionFacts;
    expect(readFacts(call, raw, [])).toBeNull();
  });

  it('knows what everybody knows about these people', async () => {
    const line = '500 c | x 340 c | x 900 c | x 2400 f';
    const board = 'Qs 7h 2c 9d 4s';
    const bluff = playHand([20_000, 20_000], line, { holes: ['Ah 5d'], board });
    const value = playHand([20_000, 20_000], line, { holes: ['Ah Qd'], board });
    /** What betting big gains over checking on the river, in big blinds, and how often it gets a fold. */
    const gain = async (state: HandState, style: Style): Promise<{ usual: number; now: number; folds: number; usually: number }> => {
      const all = await readAll(state, [style]);
      const { facts, reads } = all[all.length - 1];
      const [check, bet] = [0, facts.chosen];
      const [usual, now] = [facts.options, reads!.options].map((o) => (o[bet].ev - o[check].ev) / 200);
      return { usual, now, folds: reads!.options[bet].response!.fold, usually: facts.options[bet].response!.fold };
    };
    const [station, nit, paid] = [await gain(bluff, 'station'), await gain(bluff, 'nit'), await gain(value, 'station')];
    expect(station.folds, 'a station hardly folds').toBeLessThan(station.usually);
    expect(station.now, 'bluffing a station').toBeLessThan(0);
    expect(nit.now, 'bluffing a nit works better').toBeGreaterThan(station.now + 1);
    expect(paid.now, 'betting a good hand').toBeGreaterThan(2);
  }, 60_000);

  it('does nothing where nobody has a style, and stops once the player is out', async () => {
    const start = vi.spyOn(engine, 'start');
    const deals = vi.spyOn(engine, 'deal');
    const over = playHand([20_000, 20_000, 20_000], 'f 500 c | x 340 c | x x | x x', { button: 0 });
    const [first] = decisionsOf(over);
    const scout = new Scout(engine, clock);
    expect(await scout.read(over, profilesOf(over, ['gto', 'adaptive']), first)).toBeNull();
    expect(start).not.toHaveBeenCalled();
    expect(await scout.read(over, profilesOf(over, ['nit', 'station']), first)).not.toBeNull();
    // Another hand, so that the first one is given up if there is anything left to do.
    expect(start).toHaveBeenCalledTimes(1);
    expect(deals).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('answers with what it has when nobody can wait', async () => {
    const seats = (state: HandState): SeatProfile[] => profilesOf(state, ['station']);
    const now = playHand([20_000, 20_000], '500 c | x', { holes: ['Ah Qd'], board: 'Qs 7h 2c' });
    // Every look at the clock takes a second.
    let time = 0;
    const scout = new Scout(engine, () => (time += 1000));
    scout.see(now, seats(now));
    const facts = await scout.read(now, seats(now), now.events.length, 1);
    expect(facts === null || facts.options.length > 1).toBe(true);
    expect(await scout.read(now, seats(now), now.events.length)).not.toBeNull();
  });

  it('answers for the hand on the table first, and gives up none of the others', async () => {
    const hand = (id: string, line: string): HandState => {
      const state = playHand([20_000, 20_000], line, { holes: ['Ah Qd'], board: 'Qs 7h 2c 9d 4s' });
      return { ...state, config: { ...state.config, id } };
    };
    const seats = (state: HandState): SeatProfile[] => profilesOf(state, ['station']);
    const earlier = ['first', 'second', 'third', 'fourth'].map((id) => hand(id, '500 c | x 340 c | x x | x x'));
    const lastOf = (scout: Scout, state: HandState) => scout.read(state, seats(state), decisionsOf(state).at(-1)!);

    const alone = [];
    for (const state of earlier) alone.push(await lastOf(new Scout(engine, clock), state));
    expect(alone).not.toContain(null);

    const scout = new Scout(engine, clock);
    const order: string[] = [];
    const reads = earlier.map((state) => {
      scout.see(state, seats(state));
      return lastOf(scout, state).finally(() => order.push(state.config.id));
    });
    const now = hand('now', '500 c | x');
    scout.see(now, seats(now));
    await scout.read(now, seats(now), now.events.length, 60_000).finally(() => order.push('now'));
    expect(await Promise.all(reads)).toEqual(alone);
    expect(order).toEqual(['now', 'first', 'second', 'third', 'fourth']);
  }, 60_000);
});

describe('CoachHost', () => {
  const HAND = playHand([20_000, 20_000], '500 c | x 340 c | x x | x x', { holes: ['Ah Qd'], board: 'Qs 7h 2c 9d 4s' });

  async function host(styles: readonly Style[], state = HAND): Promise<CoachHost> {
    const coach = new CoachHost();
    await coach.load(await testAssets());
    await coach.see(state, profilesOf(state, styles));
    return coach;
  }

  it('gives both opinions at once, in the order of the hand', async () => {
    const coach = await host(['nit']);
    const seen: DecisionFacts[] = [];
    const { decisions } = await coach.review(HAND, [], (facts, done, total) => {
      seen.push(facts);
      expect([done, total]).toEqual([seen.length, 4]);
    });
    expect(seen).toEqual(decisions);
    expect(decisions.map((d) => d.reads?.players)).toEqual(Array(4).fill([{ seat: 1, style: 'nit' }]));
    expect(decisions.every((d) => d.reads!.options.length === d.options.length)).toBe(true);
  }, 60_000);

  it('knows the people in a hand that was never on the table, if it is told', async () => {
    const coach = new CoachHost();
    await coach.load(await testAssets());
    const old = playHand([20_000, 20_000], '500 1600 f', { holes: ['Ah Qd'] });
    const { decisions } = await coach.review(old, profilesOf(old, ['nit']), () => {});
    expect(decisions.map((d) => d.reads?.players)).toEqual(Array(2).fill([{ seat: 1, style: 'nit' }]));
    expect(decisions.every((d) => d.offPolicy)).toBe(true);
  }, 60_000);

  it('has nothing to add against balanced players', async () => {
    const { decisions } = await (await host(['gto'])).review(HAND, [], () => {});
    expect(decisions.map((d) => d.reads)).toEqual([null, null, null, null]);
  }, 60_000);

  it('does without if it cannot be worked out', async () => {
    const coach = await host(['nit']);
    vi.spyOn(Scout.prototype, 'read').mockRejectedValue(new Error('No idea.'));
    const now = playHand([20_000, 20_000], '500 c | x', { holes: ['Ah Qd'], board: 'Qs 7h 2c' });
    const hint = await coach.hint(now);
    expect(hint.options.length).toBeGreaterThan(1);
    expect(hint.reads).toBeNull();
    vi.restoreAllMocks();
    expect((await coach.hint(now)).reads).not.toBeUndefined();
  }, 60_000);
});
