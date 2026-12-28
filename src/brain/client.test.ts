/** The whole brain as the app uses it, with the real engine, but without workers. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seededRng } from '@/poker/cards';
import { act, createHand, legal } from '@/poker/rules';
import { deal, playHand, randomAction } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import type { Delivery } from './assets';
import { createBrain, spawnHere, type BrainOptions } from './client';
import { Engine } from './engine';
import type { Assets } from './host';
import type { Port } from './remote';
import { testAssets } from './testing';
import type { Brain, BrainStatus, SeatProfile } from './types';

const profilesOf = ({ config }: HandState): SeatProfile[] =>
  config.seats.map(({ id }, seat) => ({ id, style: seat === 0 ? 'human' : 'adaptive' }));

describe('createBrain', () => {
  const open: Brain[] = [];
  const make = (options: BrainOptions = {}): Brain => {
    const brain = createBrain({ load: testAssets, spawn: spawnHere, ...options });
    open.push(brain);
    return brain;
  };
  afterEach(() => {
    open.splice(0).forEach((brain) => brain.dispose());
    vi.restoreAllMocks();
  });

  /** Random play for the player, the bots decide for themselves. */
  async function finish(brain: Brain, start: HandState, seed: number): Promise<HandState> {
    const rng = seededRng(seed);
    let state = start;
    brain.sync(state, profilesOf(state));
    while (!state.over) {
      const action = state.toAct === 0 ? randomAction(legal(state)!, rng, 0.2) : (await brain.decide(state)).action;
      state = act(state, action);
      brain.sync(state, profilesOf(state));
    }
    return state;
  }

  it('plays a hand and reviews it', async () => {
    const brain = make();
    const statuses: BrainStatus[] = [];
    await brain.init((status) => statuses.push(status));
    expect(statuses[statuses.length - 1]).toEqual({ ready: true, progress: 1, error: null });
    const over = await finish(brain, createHand(deal([20_000, 20_000, 20_000], { holes: ['As Ah'] })), 3);
    const facts = await brain.review(over);
    expect(facts.decisions.length).toBeGreaterThan(0);
    expect(facts.decisions[0].equity).toBeGreaterThan(0.6);
    const tendencies = await brain.tendencies('hero');
    expect(tendencies[0]).toMatchObject({ key: 'pre.enter', chances: 1 });
  });

  it('starts by itself when somebody asks before it is ready', async () => {
    const state = playHand([20_000, 20_000], '', { button: 1 });
    const { source } = await make().decide(state);
    expect(source).toBe('chart');
  });

  it('knows exact chances and the charts', async () => {
    const brain = make();
    const [aces, kings] = await brain.equity(playHand([1000, 1000], '', { holes: ['As Ah', 'Kd Kc'] }).config.seats.map((s) => s.hole), []);
    expect(aces.equity).toBeCloseTo(0.8126, 3);
    expect(aces.equity + kings.equity).toBeCloseTo(1, 6);
    const { players, depths } = await brain.chartIndex();
    expect(players).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(depths).toContain(100);
    const first = await brain.chart(6, 100, '');
    expect(first).toMatchObject({ position: 'LJ', line: '', players: 6 });
    expect(first.total.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 2);
    // Everybody folds to the button, who raises; then the small blind is next.
    const button = await brain.chart(6, 100, 'fff');
    expect(button.position).toBe('BTN');
    const raise = button.actions.findIndex((a) => a.kind === 'raise');
    expect(button.total[raise]).toBeGreaterThan(first.total[first.actions.findIndex((a) => a.kind === 'raise')]);
    expect((await brain.chart(6, 100, 'fffr')).position).toBe('SB');
    expect((await brain.chart(2, 100, '')).position).toBe('BTN');
    await expect(brain.chart(6, 100, 'fffx')).rejects.toThrow('no chart');
  });

  it('keeps what it has learned', async () => {
    const [one, two] = [make(), make()];
    const over = playHand([20_000, 20_000], '500 c | x 500 f');
    await one.init();
    one.sync(over, profilesOf(over));
    const memory = await one.exportMemory();
    await two.importMemory(memory);
    expect(await two.tendencies('hero')).toEqual(await one.tendencies('hero'));
    expect((await two.tendencies('hero')).length).toBe(13);
    await expect(two.importMemory('{"version":7}')).rejects.toThrow('remembered');
    await expect(two.importMemory('nonsense')).rejects.toThrow();
  });

  it('learns nothing from practice, also when it has never seen the hand before', async () => {
    const brain = make();
    await brain.init();
    const over = playHand([20_000, 20_000], '500 c | x 500 f');
    brain.sync(over, profilesOf(over));
    const memory = await brain.exportMemory();
    const later = make();
    await later.importMemory(memory);
    const chances = async (): Promise<number[]> => (await later.tendencies('hero')).map((t) => t.chances);
    const before = await chances();
    expect(before.some((n) => n > 0)).toBe(true);

    later.sync(createHand(over.config), profilesOf(over), false);
    let again = playHand([20_000, 20_000], '500 c | x');
    later.sync(again, profilesOf(again), false);
    again = act(again, legal(again)!.check!);
    expect((await later.decide(again)).source).toBe('solver');
    later.sync(again, profilesOf(again), false);
    await later.exportMemory();
    expect(await chances()).toEqual(before);
  });

  it('goes on after the engine has crashed', async () => {
    const brain = make();
    await brain.init();
    const over = playHand([20_000, 20_000], '500 c | x 500 f');
    brain.sync(over, profilesOf(over));
    await brain.exportMemory();
    // Once, in the middle of the next decision.
    const decide = vi.spyOn(Engine.prototype, 'decide').mockImplementationOnce(function (this: Engine) {
      this.deal([0, 0, 0]);
      return null;
    });
    const state = playHand([20_000, 20_000], '', { button: 1 });
    brain.sync(state, profilesOf(state));
    const { source } = await brain.decide({ ...state, config: { ...state.config, id: 'next' } });
    expect(decide).toHaveBeenCalledTimes(2);
    expect(source).toBe('chart');
    // The new engine knows what the old one had learned.
    expect((await brain.tendencies('hero'))[0].chances).toBe(1);
  });

  it('goes on after a new engine could not be made at once', async () => {
    const complain = vi.spyOn(console, 'error').mockImplementation(() => {});
    const brain = make();
    await brain.init();
    vi.spyOn(Engine.prototype, 'decide').mockImplementationOnce(function (this: Engine) {
      this.deal([0, 0, 0]);
      return null;
    });
    vi.spyOn(WebAssembly, 'instantiate').mockRejectedValueOnce(new Error('Out of memory'));
    const { config, ...state } = playHand([20_000, 20_000], '', { button: 1 });
    const sources = [];
    for (const id of ['one', 'two', 'three']) sources.push((await brain.decide({ ...state, config: { ...config, id } })).source);
    expect(sources).toEqual(['fallback', 'chart', 'chart']);
    expect(complain).toHaveBeenCalledTimes(1);
  });

  it('starts again when a worker has died', async () => {
    const complain = vi.spyOn(console, 'error').mockImplementation(() => {});
    const kill: ((error: Error) => void)[] = [];
    const load = vi.fn(testAssets);
    const brain = make({
      load,
      spawn: (role, onFailure) => {
        kill.push(onFailure);
        return spawnHere(role);
      },
    });
    await brain.init();
    const over = playHand([20_000, 20_000], '500 c | x 500 f');
    brain.sync(over, profilesOf(over));
    await brain.exportMemory();
    // The coach goes first, in the middle of a question to the bots.
    const state = { ...playHand([20_000, 20_000], '', { button: 1 }) };
    const answer = brain.decide({ ...state, config: { ...state.config, id: 'next' } });
    await brain.init();
    kill[1](new Error('out of memory'));
    kill[0](new Error('out of memory'));
    expect((await answer).source).toBe('chart');
    expect(kill).toHaveLength(4);
    expect(load).toHaveBeenCalledTimes(1);
    expect((await brain.tendencies('hero'))[0].chances).toBe(1);
    expect((await brain.review(over)).decisions.length).toBeGreaterThan(0);
    expect(complain).not.toHaveBeenCalled();
  });

  it('plays something simple rather than nothing if the engine cannot be used', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const load = (): Promise<Assets> => Promise.reject(new Error('offline'));
    const brain = make({ load });
    const statuses: BrainStatus[] = [];
    await expect(brain.init((s) => statuses.push(s))).rejects.toThrow('offline');
    expect(statuses).toEqual([{ ready: false, progress: 0, error: 'offline' }]);
    const free = await brain.decide(playHand([20_000, 20_000], 'c'));
    expect(free).toMatchObject({ action: { kind: 'check' }, source: 'fallback' });
    const costly = await brain.decide(playHand([20_000, 20_000], '2000'));
    expect(costly.action.kind).toBe('fold');
    const cheap = await brain.decide(playHand([20_000, 20_000], '500 c | x 200 c | x 200'));
    expect(cheap.action.kind).toBe('call');
  });

  it('says nothing when the player leaves while a bot is thinking', async () => {
    const complain = vi.spyOn(console, 'error').mockImplementation(() => {});
    const brain = make();
    await brain.init();
    const left = playHand([20_000, 20_000], '500 c', { board: 'Kh 7c 2d' });
    brain.sync(left, profilesOf(left));
    const answer = brain.decide(left);
    // By now the question is on its way.
    await brain.init();
    const next = createHand({ ...deal([20_000, 20_000]), id: 'another table' });
    brain.sync(next, profilesOf(next));
    expect(await answer).toMatchObject({ source: 'fallback' });
    expect(complain).not.toHaveBeenCalled();
  });

  describe('while a bot is thinking', () => {
    const DECISION = { action: { kind: 'call', to: 200 }, mix: [], source: 'chart', ms: 0, lean: null };
    let timers: { at: number; readonly every: number | null; readonly call: () => void }[];
    let time: number;

    beforeEach(() => {
      [timers, time] = [[], 0];
      const add = (every: boolean) => (call: () => void, ms: number) => {
        const timer = { at: time + ms, every: every ? ms : null, call };
        timers.push(timer);
        return timer;
      };
      const remove = (timer: unknown): void => {
        timers = timers.filter((other) => other !== timer);
      };
      vi.stubGlobal('setTimeout', add(false));
      vi.stubGlobal('setInterval', add(true));
      vi.stubGlobal('clearTimeout', remove);
      vi.stubGlobal('clearInterval', remove);
    });
    afterEach(() => vi.unstubAllGlobals());

    async function pass(ms: number): Promise<void> {
      time += ms;
      for (const timer of timers.filter(({ at }) => at <= time)) {
        if (timer.every === null) timers = timers.filter((other) => other !== timer);
        else timer.at = time + timer.every;
        timer.call();
      }
      await new Promise((done) => setImmediate(done));
    }

    async function think(): Promise<{ readonly answer: () => void; readonly decision: ReturnType<Brain['decide']> }> {
      let answer = (): void => {};
      const spawn: BrainOptions['spawn'] = () => {
        const port: Port = {
          onmessage: null,
          postMessage(message) {
            const { id, name } = message as { id: number; name: string };
            const reply = (value: unknown): void => port.onmessage?.({ data: { id, kind: 'done', value } } as MessageEvent);
            if (name === 'decide') answer = () => reply(DECISION);
            else queueMicrotask(() => reply(null));
          },
        };
        return { port, close: () => {} };
      };
      const brain = make({ spawn, load: async () => ({ engine: {}, charts: [] }) as unknown as Delivery });
      await brain.init();
      const decision = brain.decide(playHand([20_000, 20_000], ''));
      await pass(0);
      return { answer: () => answer(), decision };
    }

    it('gives it the time that is left when the phone has slept', async () => {
      const { answer, decision } = await think();
      await pass(60_000);
      answer();
      expect(await decision).toEqual(DECISION);
      expect(timers.filter(({ every }) => every === 1000)).toEqual([]);
    });

    it('does not wait for ever', async () => {
      const complain = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { decision } = await think();
      for (let second = 0; second < 15; second++) await pass(1000);
      expect((await decision).source).toBe('fallback');
      expect(complain).toHaveBeenCalledWith(expect.any(String), new Error('No answer in time.'));
    });
  });

  it('works without workers if the browser refuses them', async () => {
    const spawn = vi.fn((): never => {
      throw new Error('not allowed');
    });
    const brain = make({ spawn });
    await brain.init();
    expect(spawn).toHaveBeenCalled();
    expect((await brain.chartIndex()).players).toContain(6);
  });

  describe('when some charts come later', () => {
    /** Starts with the one for two players and 100 big blinds. */
    const inPieces = async (rest: () => Promise<Assets['charts']>): Promise<Delivery> => {
      const { engine, charts } = await testAssets();
      return { engine, charts: charts.slice(0, 1), rest };
    };
    const others = async (): Promise<Assets['charts']> => (await testAssets()).charts.slice(1);
    const depthsOf = async (brain: Brain): Promise<readonly number[]> => (await brain.chartIndex()).depths;
    const ALL = [12, 20, 35, 60, 100, 200];

    it('plays without them, and shows the charts once they are there', async () => {
      let send = (_: Assets['charts']): void => {};
      const load = vi.fn(() => inPieces(() => new Promise((resolve) => (send = resolve))));
      const brain = make({ load });
      const table = { players: 2, depth: 100 };
      await brain.init(undefined, table);
      expect(load).toHaveBeenCalledWith(expect.anything(), table);
      const state = playHand([20_000, 20_000], '', { button: 1 });
      expect((await brain.decide(state)).source).toBe('chart');
      const depths = depthsOf(brain);
      const over = playHand([20_000, 20_000], '500 c | x 500 f');
      brain.sync(over, profilesOf(over));
      expect((await brain.review(over)).decisions.length).toBeGreaterThan(0);
      send(await others());
      expect(await depths).toEqual(ALL);
    });

    it('asks again for what did not arrive', async () => {
      const rest = vi.fn(others).mockRejectedValueOnce(new Error('no network'));
      const brain = make({ load: () => inPieces(rest) });
      await brain.init();
      await vi.waitFor(() => expect(rest).toHaveBeenCalledTimes(1));
      expect(await depthsOf(brain)).toEqual(ALL);
      expect(await depthsOf(brain)).toEqual(ALL);
      expect(rest).toHaveBeenCalledTimes(2);
    });

    it('gives them to those who start later, too', async () => {
      const kill: ((error: Error) => void)[] = [];
      const brain = make({
        load: () => inPieces(others),
        spawn: (role, onFailure) => {
          kill.push(onFailure);
          return spawnHere(role);
        },
      });
      expect(await depthsOf(brain)).toEqual(ALL);
      kill[1](new Error('out of memory'));
      expect(await depthsOf(brain)).toEqual(ALL);
      expect(kill).toHaveLength(4);
    });
  });

  it('tries again after a failed start', async () => {
    let tries = 0;
    const load = async (): Promise<Assets> => {
      if (++tries === 1) throw new Error('no network');
      return testAssets();
    };
    const brain = make({ load });
    await expect(brain.init()).rejects.toThrow('no network');
    await expect(brain.init()).resolves.toBeUndefined();
  });
});
