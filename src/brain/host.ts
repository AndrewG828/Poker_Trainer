/**
 * What runs inside the two workers: one for the bots, one for the coach. Each
 * has its own engine. If an engine ever crashes, a new one takes its place and
 * the question is asked once more.
 */
import type { Card, HandState, Hole } from '@/poker/types';
import { Analyst } from './analyst';
import { Bots } from './bots';
import { chartIndexOf, chartNodeOf } from './chartNode';
import { Engine } from './engine';
import type { PublicHand } from './hand';
import type { BotDecision, ChartIndex, ChartNode, DecisionFacts, Equity, HandFacts, SeatProfile, Tendency } from './types';

export interface Assets {
  readonly engine: WebAssembly.Module;
  readonly charts: readonly Uint8Array<ArrayBuffer>[];
}

const clock = {
  now: () => performance.now(),
  random: () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32,
};

/** Keeps something that works with an engine, and builds it again after a crash. */
class Room<T extends { readonly engine: Engine }> {
  private readonly charts: Assets['charts'][number][];
  private latest: Promise<T>;

  constructor(
    private readonly assets: Assets,
    private readonly isReview: boolean,
    private readonly furnish: (engine: Engine) => T,
  ) {
    this.charts = [...assets.charts];
    this.latest = this.make();
  }

  private async make(): Promise<T> {
    const engine = await Engine.create(this.assets.engine, this.isReview);
    for (const chart of this.charts) engine.addChart(chart);
    return this.furnish(engine);
  }

  /** The current one, or a new one if that has crashed. */
  async ready(): Promise<T> {
    const { latest } = this;
    const it = await latest;
    if (!it.engine.isBroken) return it;
    if (this.latest === latest) this.latest = this.make();
    return this.ready();
  }

  async use<R>(ask: (it: T) => R | Promise<R>): Promise<R> {
    const it = await this.ready();
    try {
      return await ask(it);
    } catch (error) {
      if (!it.engine.isBroken) throw error;
      return ask(await this.ready());
    }
  }

  /** Charts that arrive later, even in the middle of a hand. */
  async add(charts: Assets['charts']): Promise<void> {
    this.charts.push(...charts);
    await this.use(({ engine }) => charts.forEach((chart) => engine.addChart(chart)));
  }
}

const NOT_LOADED = 'Nothing has been loaded yet.';

export class BotsHost {
  private room: Room<{ readonly engine: Engine; readonly bots: Bots }> | null = null;
  /** For the next engine, should this one crash. */
  private memory: Uint8Array | null = null;
  private strength = 1;

  async load(assets: Assets): Promise<void> {
    this.room = new Room(assets, false, (engine) => {
      if (this.memory) engine.loadMemory(this.memory);
      engine.setStrength(this.strength);
      return { engine, bots: new Bots(engine, clock) };
    });
    await this.room.ready();
  }

  addCharts(charts: Assets['charts']): Promise<void> {
    return this.open.add(charts);
  }

  private get open(): NonNullable<typeof this.room> {
    if (!this.room) throw new Error(NOT_LOADED);
    return this.room;
  }

  see(hand: PublicHand): Promise<void> {
    return this.open.use(({ bots }) => bots.see(hand));
  }

  decide(hand: PublicHand, hole: Hole): Promise<BotDecision> {
    return this.open.use(({ bots }) => bots.decide(hand, hole));
  }

  tendencies(id: string): Promise<Tendency[]> {
    return this.open.use(({ bots }) => bots.tendencies(id, this.strength));
  }

  /** Everything known about people, the hand seen last included. */
  async save(): Promise<Uint8Array> {
    this.memory = await this.open.use(({ bots }) => bots.save());
    return this.memory;
  }

  async restore(memory: Uint8Array): Promise<void> {
    this.memory = memory;
    await this.open.use(({ engine }) => engine.loadMemory(memory));
  }

  async setStrength(strength: number): Promise<void> {
    this.strength = strength;
    await this.open.use(({ engine }) => engine.setStrength(strength));
  }
}

export class CoachHost {
  private room: Room<{ readonly engine: Engine; readonly analyst: Analyst }> | null = null;

  async load(assets: Assets): Promise<void> {
    this.room = new Room(assets, true, (engine) => ({ engine, analyst: new Analyst(engine, clock.now) }));
    await this.room.ready();
  }

  addCharts(charts: Assets['charts']): Promise<void> {
    return this.open.add(charts);
  }

  private get open(): NonNullable<typeof this.room> {
    if (!this.room) throw new Error(NOT_LOADED);
    return this.room;
  }

  see(state: HandState, seats: readonly SeatProfile[]): Promise<void> {
    return this.open.use(({ analyst }) => analyst.see(state, seats));
  }

  hint(state: HandState): Promise<DecisionFacts> {
    return this.open.use(({ analyst }) => analyst.hint(state));
  }

  review(state: HandState, onDecision: (facts: DecisionFacts, done: number, total: number) => void): Promise<HandFacts> {
    return this.open.use(({ analyst }) => analyst.review(state, onDecision));
  }

  odds(holes: readonly Hole[], board: readonly Card[]): Promise<Equity[]> {
    return this.open.use(({ engine }) => engine.odds(holes, board));
  }

  chartIndex(): Promise<ChartIndex> {
    return this.open.use(({ engine }) => chartIndexOf(engine));
  }

  chart(players: number, depth: number, line: string): Promise<ChartNode> {
    return this.open.use(({ engine }) => chartNodeOf(engine, players, depth, line));
  }
}
