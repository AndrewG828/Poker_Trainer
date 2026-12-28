/**
 * What runs inside the two workers: one for the bots, one for the coach. Each
 * has its own engine, and the coach gets another one once somebody at the table
 * plays in a style of their own. If an engine ever crashes, a new one takes its
 * place and the question is asked once more.
 */
import type { Card, HandState, Hole } from '@/poker/types';
import { Analyst, decisionsOf, LONGEST_HINT_MS } from './analyst';
import { Bots } from './bots';
import { chartIndexOf, chartNodeOf } from './chartNode';
import { Engine, type Role } from './engine';
import type { PublicHand } from './hand';
import { readFacts, Scout, strangersAt } from './scout';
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
  private latest: Promise<T> | null = null;

  constructor(
    private readonly assets: Assets,
    private readonly role: Role,
    private readonly furnish: (engine: Engine) => T,
  ) {
    this.charts = [...assets.charts];
  }

  private async make(): Promise<T> {
    const charts = [...this.charts];
    const engine = await Engine.create(this.assets.engine, this.role);
    for (const chart of charts) engine.addChart(chart);
    return this.furnish(engine);
  }

  /** The current one, or a new one if that has crashed. Whoever asks after a failure tries again. */
  async ready(): Promise<T> {
    const latest = (this.latest ??= this.make());
    const forget = (): void => {
      if (this.latest === latest) this.latest = null;
    };
    const it = await latest.catch((error: unknown) => {
      forget();
      throw error;
    });
    if (!it.engine.isBroken) return it;
    forget();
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

  /** Charts that arrive later, even in the middle of a hand. Whatever is made from now on has them from the start. */
  async add(charts: Assets['charts']): Promise<void> {
    const { latest } = this;
    this.charts.push(...charts);
    const it = await latest?.catch(() => null);
    if (it && !it.engine.isBroken) for (const chart of charts) it.engine.addChart(chart);
  }
}

const NOT_LOADED = 'Nothing has been loaded yet.';

export class BotsHost {
  private room: Room<{ readonly engine: Engine; readonly bots: Bots }> | null = null;
  /** For the next engine, should this one crash. */
  private memory: Uint8Array | null = null;
  private strength = 1;

  async load(assets: Assets): Promise<void> {
    this.room = new Room(assets, 'bots', (engine) => {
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
  private assets: Assets | null = null;
  private scouts: Room<{ readonly engine: Engine; readonly scout: Scout }> | null = null;
  /** Everybody who has been at the table. */
  private readonly people = new Map<string, SeatProfile>();

  async load(assets: Assets): Promise<void> {
    this.assets = assets;
    this.room = new Room(assets, 'coach', (engine) => ({ engine, analyst: new Analyst(engine, clock.now) }));
    await this.room.ready();
  }

  async addCharts(charts: Assets['charts']): Promise<void> {
    if (this.assets) this.assets = { ...this.assets, charts: [...this.assets.charts, ...charts] };
    await Promise.all([this.open.add(charts), this.scouts?.add(charts)]);
  }

  private get open(): NonNullable<typeof this.room> {
    if (!this.room) throw new Error(NOT_LOADED);
    return this.room;
  }

  async see(state: HandState, seats: readonly SeatProfile[]): Promise<void> {
    for (const seat of seats) this.people.set(seat.id, seat);
    await this.open.use(({ analyst }) => analyst.see(state, seats));
    if (this.scouts || strangersAt(state, seats, 0).length > 0) await this.scouting?.use(({ scout }) => scout.see(state, seats));
  }

  private seatsOf({ config }: HandState, given: readonly SeatProfile[]): SeatProfile[] {
    return config.seats.map(({ id }) => given.find((seat) => seat.id === id) ?? this.people.get(id) ?? { id, style: 'gto' });
  }

  /** Only made once it is needed, because it takes as much memory as everything else in here. */
  private get scouting(): typeof this.scouts {
    if (!this.scouts && this.assets) {
      this.scouts = new Room(this.assets, 'scout', (engine) => ({ engine, scout: new Scout(engine, clock.now) }));
    }
    return this.scouts;
  }

  async hint(state: HandState, given: readonly SeatProfile[] = []): Promise<DecisionFacts> {
    const seats = this.seatsOf(state, given);
    const reading = this.read(state, seats, state.events.length, LONGEST_HINT_MS);
    const facts = await this.open.use(({ analyst }) => analyst.hint(state, seats));
    return (await reading)(facts);
  }

  async review(
    state: HandState,
    given: readonly SeatProfile[],
    onDecision: (facts: DecisionFacts, done: number, total: number) => void,
  ): Promise<HandFacts> {
    const seats = this.seatsOf(state, given);
    const reading = new Map(decisionsOf(state).map((event) => [event, this.read(state, seats, event)]));
    const withReads = async (facts: DecisionFacts): Promise<DecisionFacts> =>
      (await (reading.get(facts.event) ?? this.read(state, seats, facts.event)))(facts);
    let told = Promise.resolve();
    const review = await this.open.use(({ analyst }) =>
      analyst.review(
        state,
        (facts, done, total) => {
          const whole = withReads(facts);
          told = told.then(async () => onDecision(await whole, done, total));
        },
        seats,
      ),
    );
    await told;
    return { ...review, decisions: await Promise.all(review.decisions.map(withReads)) };
  }

  /** Finds out what is best against the people who are in the hand, to be added to the facts. They can do without it. */
  private async read(
    state: HandState,
    seats: readonly SeatProfile[],
    event: number,
    patience?: number,
  ): Promise<(facts: DecisionFacts) => DecisionFacts> {
    const players = strangersAt(state, seats, event);
    const raw = players.length > 0 ? await this.scouting?.use(({ scout }) => scout.read(state, seats, event, patience)).catch(() => null) : null;
    return (facts) => ({ ...facts, reads: raw ? readFacts(facts, raw, players) : null });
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
