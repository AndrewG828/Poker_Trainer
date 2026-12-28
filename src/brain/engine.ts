/**
 * The Rust engine as a TypeScript class (engine/src/api.rs is the other side).
 * One instance follows one hand at a time. Runs in the workers and in tests.
 *
 * Seats are the engine's own here, see `seats.ts`.
 */
import type { Action, ActionKind, Card, Cents, Hole } from '@/poker/types';

const KINDS: readonly ActionKind[] = ['fold', 'check', 'call', 'bet', 'raise'];
const COMBOS = 1326;
const CLASSES = 169;
const NO_CARD = 255;

/** Memory an engine may keep from one hand to the next. Pots with many players need more for a while. */
const MOST_KEPT = 80 * 2 ** 20;

/** What the compiled engine exports. */
interface Exports {
  readonly memory: WebAssembly.Memory;
  init(review: number, effort: number): void;
  input(bytes: number): number;
  head_ptr(): number;
  head_len(): number;
  bulk_ptr(): number;
  bulk_len(): number;
  bytes_ptr(): number;
  fault_ptr(): number;
  fault_len(): number;
  add_chart(bytes: number): number;
  start(seed: number): void;
  act(kind: number, to: number): void;
  watch(on: number): void;
  deal(a: number, b: number, c: number): void;
  to_act(): number;
  legal(): number;
  look(a: number, b: number): void;
  keep(a: number, b: number): void;
  ready(kind: number, to: number): number;
  run(iterations: number, progress: number): void;
  iterations(): number;
  enough(share: number): number;
  done(): number;
  weight(): number;
  focuses(): number;
  decide(a: number, b: number, dice: number): number;
  strength(x: number): void;
  tendencies(low: number, high: number): void;
  save_memory(): number;
  load_memory(bytes: number): void;
  facts(upto: number, a: number, b: number, kind: number, to: number): number;
  hand_equity(seat: number, a: number, b: number): number;
  odds(players: number, board: number): void;
  charts(): void;
  chart(players: number, depth: number, bytes: number): number;
}

export interface EngineSeat {
  readonly stack: Cents;
  /** See `styleCode`. */
  readonly style: number;
  readonly id: bigint;
}

export interface EngineDecision {
  readonly action: Action;
  readonly source: 'chart' | 'solver';
  readonly mix: readonly { readonly action: Action; readonly freq: number }[];
  /** Habit that moved the decision: its place among the thirteen, and how much. */
  readonly lean: { readonly key: number; readonly strength: number } | null;
}

export interface RawOption {
  readonly action: Action;
  readonly freq: number;
  /** Cents compared with folding. */
  readonly ev: number;
  readonly noise: number;
  readonly rangeFreq: number;
  readonly response: {
    readonly fold: number;
    readonly raise: number;
    readonly equityWhenCalled: number;
    readonly equityWhenFolded: number;
  } | null;
}

/** A decision as the engine sees it. Lists of 1326 numbers follow the order of `COMBOS`. */
export interface RawFacts {
  readonly seat: number;
  readonly pot: Cents;
  readonly toCall: Cents;
  readonly equity: number;
  readonly rangeEquity: number;
  /** Before the flop, per seat: win chance of the two cards against that seat's range alone. Otherwise empty. */
  readonly versus: readonly number[];
  readonly source: 'chart' | 'solver';
  /** Players the solution takes into account. */
  readonly players: number;
  readonly options: readonly RawOption[];
  /** Per seat: how much of every combination is still possible. Empty (all 0) for players who have folded. */
  readonly reach: readonly Float32Array[];
  /** Per seat: win chance of every combination against the others. */
  readonly equities: readonly Float32Array[];
  /** Per option: how often every combination takes it. */
  readonly strategy: readonly Float32Array[];
}

export interface RawTendency {
  readonly observed: number;
  readonly expected: number;
  readonly chances: number;
  readonly shift: number;
  readonly trust: number;
}

export interface RawChart {
  /** Seat to act, or -1 when the line is over. */
  readonly seat: number;
  readonly depth: number;
  readonly options: readonly { readonly kind: ActionKind; readonly toBb: number; readonly allIn: boolean; readonly hasMore: boolean }[];
  readonly reach: Float32Array;
  readonly freq: readonly Float32Array[];
  readonly ev: readonly Float32Array[];
}

const kindCode = (action: Action): number => KINDS.indexOf(action.kind);

/**
 * What an engine works for (in the order of `init` in engine/src/api.rs). The coach takes more time than the bots.
 * The scout knows how everybody with a style plays, and finds out what is best against them.
 */
const ROLES = ['bots', 'coach', 'scout'] as const;
export type Role = (typeof ROLES)[number];

interface Setup {
  readonly role: Role;
  /** Share of the usual work. Tests lower it to be done sooner. */
  readonly effort: number;
  readonly mostKept: number;
}

export class Engine {
  private x: Exports;
  private isDead = false;
  private isWatching = true;
  private strength = 1;
  private readonly loaded: Uint8Array[] = [];
  private owner: object | null = null;
  private readonly waiting = new Map<object, Exports>();

  private constructor(
    private readonly module: WebAssembly.Module,
    instance: WebAssembly.Instance,
    private readonly setup: Setup,
  ) {
    this.x = this.open(instance);
  }

  static async create(module: WebAssembly.Module, role: Role, { effort = 1, mostKept = MOST_KEPT }: Partial<Setup> = {}): Promise<Engine> {
    return new Engine(module, await WebAssembly.instantiate(module, {}), { role, effort, mostKept });
  }

  private open(instance: WebAssembly.Instance): Exports {
    const raw = instance.exports as unknown as Exports;
    const guard =
      (call: (...args: number[]) => number) =>
      (...args: number[]): number => {
        try {
          return call(...args);
        } catch (error) {
          this.isDead = true;
          const words = new TextDecoder().decode(new Uint8Array(raw.memory.buffer, raw.fault_ptr(), raw.fault_len()));
          throw new Error(`The engine has crashed: ${words || String(error)}`);
        }
      };
    const x = Object.fromEntries(
      Object.entries(instance.exports).map(([name, it]) => [name, typeof it === 'function' ? guard(it as () => number) : it]),
    ) as unknown as Exports;
    x.init(ROLES.indexOf(this.setup.role), this.setup.effort);
    return x;
  }

  /** The memory of an engine only ever grows. To give it back, a new one takes over with the same knowledge. */
  private renew(): void {
    const memory = this.saveMemory();
    this.x = this.open(new WebAssembly.Instance(this.module, {}));
    this.loaded.forEach((chart) => this.readChart(this.x, chart));
    this.loadMemory(memory);
    this.setStrength(this.strength);
    this.setWatching(this.isWatching);
  }

  /** Not for the bots: hands that wait do not learn from each other. */
  turnTo(owner: object): void {
    if (this.owner === owner) return;
    const own = this.waiting.get(owner);
    this.waiting.delete(owner);
    if (this.owner) this.waiting.set(this.owner, this.x);
    if (own) this.x = own;
    else if (this.owner) this.renew();
    this.owner = owner;
  }

  letGo(owner: object): void {
    this.waiting.delete(owner);
    if (this.owner === owner) this.owner = null;
  }

  /** After a crash nothing in here can be trusted any more: make a new one. */
  get isBroken(): boolean {
    return this.isDead;
  }

  private put(bytes: Uint8Array, x = this.x): void {
    // Making room may move the memory, so it has to be looked up afterwards.
    const at = x.input(bytes.length);
    new Uint8Array(x.memory.buffer, at, bytes.length).set(bytes);
  }

  /** The last answer. Copied, because the memory may move with the next call. */
  private head(): number[] {
    return Array.from(new Float64Array(this.x.memory.buffer, this.x.head_ptr(), this.x.head_len()));
  }

  private bulk(width: number): Float32Array[] {
    const all = new Float32Array(this.x.memory.buffer, this.x.bulk_ptr(), this.x.bulk_len()).slice();
    return Array.from({ length: all.length / width }, (_, i) => all.subarray(i * width, (i + 1) * width));
  }

  addChart(bytes: Uint8Array): void {
    for (const x of [this.x, ...this.waiting.values()]) this.readChart(x, bytes);
    this.loaded.push(bytes);
  }

  private readChart(x: Exports, bytes: Uint8Array): void {
    this.put(bytes, x);
    if (!x.add_chart(bytes.length)) throw new Error('A preflop chart could not be read.');
  }

  start(seats: readonly EngineSeat[], blinds: { readonly sb: Cents; readonly bb: Cents; readonly chip: Cents }, seed: number): void {
    if (this.x.memory.buffer.byteLength > this.setup.mostKept) this.renew();
    const numbers = Int32Array.from([
      seats.length,
      blinds.sb,
      blinds.bb,
      blinds.chip,
      ...seats.flatMap((s) => [s.stack, s.style, Number(BigInt.asIntN(32, s.id)), Number(BigInt.asIntN(32, s.id >> 32n))]),
    ]);
    this.put(new Uint8Array(numbers.buffer));
    this.x.start(seed >>> 0);
  }

  act(action: Action): void {
    this.x.act(kindCode(action), action.to);
  }

  /** Whether what happens from here on is remembered. Off while a hand is played again. */
  setWatching(isWatching: boolean): void {
    this.isWatching = isWatching;
    this.x.watch(isWatching ? 1 : 0);
  }

  deal(cards: readonly Card[]): void {
    this.x.deal(cards[0] ?? NO_CARD, cards[1] ?? NO_CARD, cards[2] ?? NO_CARD);
  }

  /** -1 if nobody is to act. */
  get toAct(): number {
    return this.x.to_act();
  }

  /** What the player to act may do, to compare the rules on both sides. `raise` is null if there is no raising. */
  legal(): { pot: Cents; toCall: Cents; raise: { min: Cents; max: Cents } | null } | null {
    if (!this.x.legal()) return null;
    const [pot, toCall, min, max] = this.head();
    return { pot, toCall, raise: max > 0 ? { min, max } : null };
  }

  /** The bot to act looks at its cards. Has to come before `isReady`. */
  look(hole: Hole): void {
    this.x.look(...hole);
  }

  /** The hand the coach looks at. */
  keep(hole: Hole): void {
    this.x.keep(...hole);
  }

  /** `wanted` has to be among the options. */
  isReady(wanted: Action | null = null): boolean {
    return this.x.ready(wanted ? kindCode(wanted) : -1, wanted?.to ?? -1) === 1;
  }

  /** `progress` is the share of the available time that is gone. */
  run(iterations: number, progress: number): void {
    this.x.run(iterations, progress);
  }

  get iterations(): number {
    return this.x.iterations();
  }

  /** Rounds after which this share of the usual work is done. Something unforeseen makes half of it due again. */
  enough(share = 1): number {
    return this.x.enough(share);
  }

  /** Share of the usual work that is done. */
  get done(): number {
    return this.x.done();
  }

  /** Rough work per iteration. */
  get weight(): number {
    return this.x.weight();
  }

  /**
   * True if every action moves the work on to what comes after it, which is so
   * with more than two players. A decision then has to be looked at while it is
   * open, and not only once the street is over.
   */
  get focuses(): boolean {
    return this.x.focuses() === 1;
  }

  /** `dice` is a random number from 0 to 1. Null if nobody is to act. */
  decide(hole: Hole, dice: number): EngineDecision | null {
    if (!this.x.decide(...hole, dice)) return null;
    const [kind, to, source, key, strength, count, ...mix] = this.head();
    return {
      action: { kind: KINDS[kind], to },
      source: source === 1 ? 'solver' : 'chart',
      lean: key < 0 ? null : { key, strength },
      mix: Array.from({ length: count }, (_, i) => ({ action: { kind: KINDS[mix[3 * i]], to: mix[3 * i + 1] }, freq: mix[3 * i + 2] })),
    };
  }

  /** How strongly adaptive bots use what they know, 0..1. */
  setStrength(strength: number): void {
    this.strength = strength;
    this.x.strength(strength);
  }

  /** The thirteen habits in the order of `TENDENCY_KEYS`; empty for somebody never seen. */
  tendencies(id: bigint): RawTendency[] {
    this.x.tendencies(Number(BigInt.asIntN(32, id)), Number(BigInt.asIntN(32, id >> 32n)));
    const numbers = this.head();
    return Array.from({ length: numbers.length / 5 }, (_, i) => {
      const [observed, expected, chances, shift, trust] = numbers.slice(5 * i);
      return { observed, expected, chances, shift, trust };
    });
  }

  saveMemory(): Uint8Array {
    const length = this.x.save_memory();
    return new Uint8Array(this.x.memory.buffer, this.x.bytes_ptr(), length).slice();
  }

  loadMemory(bytes: Uint8Array): void {
    this.put(bytes);
    this.x.load_memory(bytes.length);
  }

  /**
   * The decision to be made now if `upto` is null, or the one that followed the
   * first `upto` actions of a street after the flop. `wanted` is among the
   * options if `isReady` was asked for it.
   */
  facts(hole: Hole, upto: number | null, wanted: Action | null): RawFacts | null {
    if (!this.x.facts(upto ?? -1, ...hole, wanted ? kindCode(wanted) : -1, wanted?.to ?? -1)) return null;
    const [seat, pot, toCall, equity, rangeEquity, source, players, seats, count, ...rest] = this.head();
    const lists = this.bulk(COMBOS);
    return {
      seat,
      pot,
      toCall,
      equity,
      rangeEquity,
      versus: rest.slice(11 * count),
      source: source === 1 ? 'solver' : 'chart',
      players,
      options: Array.from({ length: count }, (_, i): RawOption => {
        const [kind, to, freq, ev, noise, rangeFreq, hasResponse, fold, raise, equityWhenCalled, equityWhenFolded] = rest.slice(11 * i);
        return {
          action: { kind: KINDS[kind], to },
          freq,
          // Folding is what the others are measured against. Rounding must not blur that.
          ev: KINDS[kind] === 'fold' ? 0 : ev,
          noise,
          rangeFreq,
          response: hasResponse ? { fold, raise, equityWhenCalled, equityWhenFolded } : null,
        };
      }),
      reach: lists.slice(0, seats),
      equities: lists.slice(seats, 2 * seats),
      strategy: lists.slice(2 * seats),
    };
  }

  /** Win chance at showdown against everybody's range at this moment. */
  handEquity(seat: number, hole: Hole): number {
    return this.x.hand_equity(seat, ...hole);
  }

  /** Exact chances with all cards known. */
  odds(holes: readonly Hole[], board: readonly Card[]): { equity: number; win: number; tie: number }[] {
    this.put(Uint8Array.from([...holes.flat(), ...board]));
    this.x.odds(holes.length, board.length);
    const numbers = this.head();
    return holes.map((_, i) => ({ equity: numbers[3 * i], win: numbers[3 * i + 1], tie: numbers[3 * i + 2] }));
  }

  /** Table sizes and depths of the charts that are loaded. */
  charts(): { players: number; depth: number }[] {
    this.x.charts();
    const numbers = this.head();
    return Array.from({ length: numbers.length / 2 }, (_, i) => ({ players: numbers[2 * i], depth: numbers[2 * i + 1] }));
  }

  /** Null if the line is not in the chart. */
  chart(players: number, depth: number, line: string): RawChart | null {
    this.put(new TextEncoder().encode(line));
    if (!this.x.chart(players, depth, line.length)) return null;
    const [seat, actualDepth, count, ...rest] = this.head();
    const lists = this.bulk(CLASSES);
    return {
      seat,
      depth: actualDepth,
      options: Array.from({ length: count }, (_, i) => ({
        kind: KINDS[rest[4 * i]],
        toBb: rest[4 * i + 1],
        allIn: rest[4 * i + 2] === 1,
        hasMore: rest[4 * i + 3] === 1,
      })),
      reach: lists[0] ?? new Float32Array(CLASSES),
      freq: lists.slice(1, 1 + count),
      ev: lists.slice(1 + count),
    };
  }
}
