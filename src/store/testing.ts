/** Stand-ins for the browser's storage, and sample data to store in it. For tests, not part of the app. */
import type { HandReview, HandSummary } from '@/coach/types';
import { act, legal } from '@/poker/rules';
import { replay, scriptOf } from '@/poker/script';
import type { Card, Cents, HandConfig, Hole } from '@/poker/types';
import type { Row } from './storage';
import type { Bot, HandRecord, HandScript, SavedSession } from './types';

/** localStorage with a size limit and an off switch. */
export class FakeStorage implements Storage {
  readonly items = new Map<string, string>();
  capacity = Infinity;
  blocked = false;
  writes = 0;

  get length() {
    return this.items.size;
  }

  private open() {
    if (this.blocked) throw new DOMException('Access is denied for this document.', 'SecurityError');
  }

  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }

  getItem(key: string) {
    this.open();
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.open();
    const others = [...this.items].reduce((sum, [k, v]) => (k === key ? sum : sum + k.length + v.length), 0);
    if (others + key.length + value.length > this.capacity) throw new DOMException('Full.', 'QuotaExceededError');
    this.writes++;
    this.items.set(key, value);
  }

  removeItem(key: string) {
    this.open();
    this.items.delete(key);
  }

  clear() {
    this.items.clear();
  }
}

type Rows = Map<string, Row>;
interface FakeRequest {
  result: unknown;
  error: Error | null;
  onsuccess: (() => void) | null;
  onerror: (() => void) | null;
  onupgradeneeded: (() => void) | null;
}

const request = (): FakeRequest => ({ result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null });

/** The part of IndexedDB the app uses. A transaction runs in one go, and undoes itself when something fails. */
export class FakeIndexedDb {
  tables = new Map<string, Rows>();
  opened = 0;
  closed = 0;
  opening: 'works' | 'hangs' | 'refuses' = 'works';
  /** Disturbs the next transactions, one entry each: an error fails it, 'hang' never answers, a number answers after so many ms. */
  faults: (Error | 'hang' | number)[] = [];
  readonly connections: { onversionchange: (() => void) | null; kill(): void }[] = [];

  get factory(): IDBFactory {
    return { open: () => this.open() } as unknown as IDBFactory;
  }

  private open(): FakeRequest {
    const asked = request();
    const mode = this.opening;
    this.opened++;
    if (mode !== 'hangs') {
      setTimeout(() => {
        if (mode === 'refuses') {
          asked.error = new Error('refused');
          asked.onerror?.();
          return;
        }
        asked.result = this.connect();
        if (this.tables.size === 0) asked.onupgradeneeded?.();
        asked.onsuccess?.();
      });
    }
    return asked;
  }

  private connect() {
    let open = true;
    const db = {
      onversionchange: null,
      objectStoreNames: { contains: (name: string) => this.tables.has(name) },
      createObjectStore: (name: string) => this.tables.set(name, new Map()),
      close: () => {
        if (open) this.closed++;
        open = false;
      },
      kill: () => {
        open = false;
      },
      transaction: () => {
        if (!open) throw new DOMException('The database connection is closing.', 'InvalidStateError');
        return this.transaction();
      },
    };
    this.connections.push(db);
    return db;
  }

  private transaction() {
    const queue: (() => void)[] = [];
    let isAborted = false;
    const tx = {
      error: null as Error | null,
      oncomplete: null as (() => void) | null,
      onabort: null as (() => void) | null,
      abort: () => {
        isAborted = true;
      },
      objectStore: (name: string) => {
        const ask = (work: (rows: Rows) => unknown) => {
          const asked = request();
          queue.push(() => {
            asked.result = work(this.tables.get(name)!);
            asked.onsuccess?.();
          });
          return asked;
        };
        const sorted = (rows: Rows) => [...rows].sort(([a], [b]) => (a < b ? -1 : 1));
        return {
          get: (id: string) => ask((rows) => structuredClone(rows.get(id))),
          getAll: () => ask((rows) => sorted(rows).map(([, row]) => structuredClone(row))),
          getAllKeys: () => ask((rows) => sorted(rows).map(([id]) => id)),
          put: (row: Row) => ask((rows) => rows.set(row.id, structuredClone(row))),
          delete: (id: string) => ask((rows) => rows.delete(id)),
          clear: () => ask((rows) => rows.clear()),
        };
      },
    };
    const fault = this.faults.shift();
    if (fault === 'hang') return tx;
    setTimeout(() => {
      if (isAborted) return tx.onabort?.();
      const before = new Map([...this.tables].map(([name, rows]) => [name, new Map(rows)]));
      try {
        for (let next = queue.shift(); next; next = queue.shift()) next();
        if (fault instanceof Error) throw fault;
        tx.oncomplete?.();
      } catch (error) {
        this.tables = before;
        tx.error = error as Error;
        tx.onabort?.();
      }
    }, typeof fault === 'number' ? fault : 0);
    return tx;
  }
}

/* ---- sample data ---- */

export function sampleBot(n: number): Bot {
  return { id: `bot${n}`, name: `Bot${n}`, style: 'adaptive', colors: ['#6FA8DC', '#2B4C7E'], blurb: 'Likes tea.' };
}

export function sampleConfig(id: string, stacks: readonly Cents[], button = 0): HandConfig {
  return {
    id,
    number: 1,
    button,
    sb: 500,
    bb: 1000,
    chip: 100,
    seats: stacks.map((stack, seat) => ({
      id: seat === 0 ? 'hero' : `bot${seat}`,
      name: seat === 0 ? 'You' : `Bot${seat}`,
      stack,
      hole: [seat * 2, seat * 2 + 1] as Hole,
    })),
    runout: [47, 48, 49, 50, 51],
  };
}

/** Everybody checks or calls, for so many actions or until the hand is over. */
export function playOn(script: HandScript, steps: number): HandScript {
  let state = replay(script);
  for (let i = 0; i < steps; i++) {
    const options = legal(state);
    const action = options && (options.check ?? options.call);
    if (!action) break;
    state = act(state, action);
  }
  return scriptOf(state);
}

export const sampleScript = (id: string, stacks: readonly Cents[], steps = 2): HandScript =>
  playOn({ config: sampleConfig(id, stacks), actions: [] }, steps);

export function sampleSession(changes: Partial<SavedSession> = {}): SavedSession {
  return {
    setup: { players: 3, bb: 1000, depth: 100, opponents: 'adaptive', freshStacks: false },
    bots: [sampleBot(1), sampleBot(2)],
    stacks: [100_000, 100_000, 100_000],
    button: 0,
    handNumber: 1,
    boughtIn: 100_000,
    hands: 0,
    startedAt: 1_766_000_000_000,
    script: null,
    ...changes,
  };
}

const START = 1_766_000_000_000;

export function sampleSummary(n: number, changes: Partial<HandSummary> = {}): HandSummary {
  return {
    id: `hand-${n}`,
    time: START + n * 60_000,
    players: 6,
    position: 'BTN',
    bb: 1000,
    net: 500,
    expectedNet: 500,
    lossBb: 0,
    hole: [51, 47],
    board: [0, 5, 10],
    decisions: [],
    flags: {
      vpip: true,
      pfr: true,
      threeBet: null,
      foldToThreeBet: null,
      cbet: true,
      foldToCbet: null,
      sawFlop: true,
      wentToShowdown: false,
      wonShowdown: false,
      aggressive: 1,
      calls: 0,
    },
    practice: false,
    reviewed: true,
    ...changes,
  };
}

export function sampleRecord(n: number, changes: Partial<HandSummary> = {}): HandRecord {
  const summary = sampleSummary(n, changes);
  return { summary, script: sampleScript(summary.id, [100_000, 100_000, 100_000]), bots: [sampleBot(1), sampleBot(2)], review: null, leftEarly: false };
}

/** A review with everything a real one can have, and with its size and untidy decimals. */
export function sampleReview(handId: string, decisions = 2): HandReview {
  const grid = Array.from({ length: 169 }, (_, i) => (i % 3 === 0 ? 0 : (i * Math.PI) % 1));
  const card = (n: number): Card => n;
  return {
    handId,
    decisions: Array.from({ length: decisions }, (_, index) => ({
      facts: {
        index,
        event: 3 + index,
        street: 1,
        board: [0, 5, 10].map(card),
        hole: [51, 47],
        position: 'BTN',
        spot: 'vs-bet',
        bb: 1000,
        pot: 9000,
        toCall: 3000,
        stack: 90_000,
        effective: 90_000,
        invested: 3000,
        spr: 10,
        opponents: 1,
        behind: 0,
        inPosition: true,
        initiative: false,
        betFaced: 1 / 2,
        bettor: 1,
        tier: 'solver',
        options: [
          { action: { kind: 'fold', to: 0 }, allIn: false, freq: 1 / 3, ev: 0, noise: 0, rangeFreq: 0.4, response: null },
          { action: { kind: 'call', to: 3000 }, allIn: false, freq: 1 / 3, ev: 1234.5678, noise: 12.3, rangeFreq: 0.5, response: null },
          {
            action: { kind: 'raise', to: 9000 },
            allIn: false,
            freq: 1 / 3,
            ev: -17.77,
            noise: 20.1,
            rangeFreq: 0.1,
            response: { fold: 1 / 3, equityWhenCalled: 0.31, equityWhenFolded: 0.7, raise: 0.05 },
          },
        ],
        chosen: 0,
        equity: 1 / 3,
        rangeEquity: 0.5,
        nuts: { hero: 0.1, villain: 0.1 },
        rank: 0.4,
        next: { outs: 5, hit: 5 / 47, danger: 0.12, volatility: 0.2 },
        blockers: { value: 0, bluffs: 0 },
        rangeGrid: grid,
        strategyGrid: [grid, grid, grid],
        villains: [
          { seat: 1, position: 'BB', name: 'Bot1', grid, combos: 412.5, width: 0.31, beaten: 0.44, classes: [{ key: 'top-pair', share: 1, beaten: 0.5 }] },
        ],
        offPolicy: false,
      },
      verdict: { grade: 'mistake', loss: 1234, lossBb: 1.234, free: false, edge: false, sizeOnly: false, best: 1, trivial: false },
      text: { id: 'OVERFOLD', headline: 'Bluff-catcher: call', body: 'You needed 25%, you had 33%.', points: ['One more reason.'], terms: ['pot-odds'] },
      price: { kind: 'call', needed: 0.25, had: 1 / 3, playsLike: 0.3 },
    })),
    focus: 0,
    lossBb: 1.234 * decisions,
    net: -3000,
    outcome: { tone: 'neutral', label: 'Clean', text: 'Nothing special.' },
    luck: [{ street: 1, board: [0, 5, 10], vsRange: 1 / 3, vsCards: null, pot: 9000 }],
    allInLuck: null,
  };
}
