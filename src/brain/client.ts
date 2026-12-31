/**
 * The real brain: two workers, one that plays for the bots and one that looks
 * over the player's shoulder, so that neither has to wait for the other.
 *
 * The bots' worker is only told what everybody at the table can see, plus the
 * two cards of the bot whose turn it is. The coach gets the whole hand: it needs
 * the player's cards, and for hindsight the ones the others really held.
 */
import { legal } from '@/poker/rules';
import type { Action, HandState } from '@/poker/types';
import { loadAssets, type Delivery } from './assets';
import { OVERTAKEN } from './bots';
import { publicPart } from './hand';
import { BotsHost, CoachHost, type Assets } from './host';
import { Remote, serve, type Port } from './remote';
import type { BotDecision, Brain, BrainStatus, BrainTable, SeatProfile } from './types';

/** Much longer than a bot ever takes. After that something is wrong, and the game has to go on. */
const PATIENCE_SECONDS = 12;
const MEMORY_VERSION = 1;

/** One end of a line to somebody who answers calls. */
export interface Line {
  readonly port: Port;
  readonly close: () => void;
}

export interface BrainOptions {
  readonly load?: (onProgress: (share: number) => void, table?: BrainTable) => Promise<Delivery>;
  readonly spawn?: (role: 'bots' | 'coach', onFailure: (error: Error) => void) => Line;
}

/** For calls nobody waits for. If something is wrong, the next question shows it. */
const ignore = (): void => {};

/** The names have to be written out: the bundler looks for exactly this. */
function spawnWorker(role: 'bots' | 'coach', onFailure: (error: Error) => void): Line {
  const worker =
    role === 'bots'
      ? new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'bots' })
      : new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'coach' });
  worker.onerror = (event) => {
    event.preventDefault();
    onFailure(new Error(event.message || 'A background worker could not be started.'));
  };
  return { port: worker, close: () => worker.terminate() };
}

/** The same without a worker, for browsers that refuse to start one, and for tests. Work comes in short slices. */
export function spawnHere(role: 'bots' | 'coach'): Line {
  const { port1, port2 } = new MessageChannel();
  serve(port1, role === 'bots' ? new BotsHost() : new CoachHost());
  const close = (): void => {
    port1.close();
    port2.close();
  };
  return { port: port2, close };
}

interface Team {
  readonly bots: Remote<BotsHost>;
  readonly coach: Remote<CoachHost>;
  /** One of them has died, and the other one has been sent home. */
  readonly isLost: () => boolean;
  readonly close: () => void;
}

async function assemble(assets: Assets, spawn: NonNullable<BrainOptions['spawn']>, onLoss: () => void): Promise<Team> {
  const lines: Line[] = [];
  const remotes: Remote<never>[] = [];
  let isLost = false;
  const close = (reason = new Error('The brain has been switched off.')): void => {
    for (const remote of remotes) remote.fail(reason);
    for (const line of lines) line.close();
  };
  const lose = (reason: Error): void => {
    if (isLost) return;
    isLost = true;
    close(reason);
    onLoss();
  };
  const connect = <T extends object>(role: 'bots' | 'coach'): Remote<T> => {
    const line = spawn(role, lose);
    const remote = new Remote<T>(line.port, lose);
    lines.push(line);
    remotes.push(remote as unknown as Remote<never>);
    return remote;
  };
  try {
    const [bots, coach] = [connect<BotsHost>('bots'), connect<CoachHost>('coach')];
    await Promise.all([bots.call('load', [assets]), coach.call('load', [assets])]);
    return { bots, coach, isLost: () => isLost, close: () => close() };
  } catch (error) {
    close();
    throw error;
  }
}

export function createBrain({ load = loadAssets, spawn = spawnWorker }: BrainOptions = {}): Brain {
  /** Who is at the table, as the coach and the bots were told last. */
  let seats: readonly SeatProfile[] = [];
  let rivals: readonly SeatProfile[] = [];
  let counts = true;
  let assets: Assets | null = null;
  /** Gets the charts that were left out so that the first hand can start sooner. Null once they are here. */
  let missing: (() => Promise<Assets['charts']>) | null = null;
  let completing: Promise<void> | null = null;
  let starting: Promise<Team> | null = null;
  let team: Team | null = null;
  let strength = 1;
  /** What the bots knew about people when it was last saved. */
  let memory: Uint8Array | null = null;
  const listeners = new Set<(status: BrainStatus) => void>();
  const tell = (status: BrainStatus): void => listeners.forEach((listener) => listener(status));

  async function start(table?: BrainTable): Promise<Team> {
    if (!assets) {
      const { rest = null, ...first } = await load((share) => tell({ ready: false, progress: 0.9 * share, error: null }), table);
      [assets, missing] = [first, rest];
    }
    const loaded = assets;
    const onLoss = (): void => {
      // While it is still starting, it is replaced below.
      if (team?.isLost()) [team, starting] = [null, null];
    };
    const made = await assemble(loaded, spawn, onLoss).catch(() => assemble(loaded, spawnHere, onLoss));
    made.bots.call('setStrength', [strength]).catch(ignore);
    if (memory) made.bots.call('restore', [memory]).catch(ignore);
    return made;
  }

  /** Everything below waits for the first `init`, or starts it. */
  const ready = (table?: BrainTable): Promise<Team> =>
    (starting ??= start(table).then(
      (made) => {
        team = made;
        tell({ ready: true, progress: 1, error: null });
        complete().catch(ignore);
        return made;
      },
      (error: unknown) => {
        // The next call tries again.
        starting = null;
        tell({ ready: false, progress: 0, error: error instanceof Error ? error.message : String(error) });
        throw error;
      },
    ));

  /** Resolves when all charts are here. If some do not arrive, the next one who needs them tries again. */
  const complete = (): Promise<void> => (completing ??= addRest().finally(() => (completing = null)));

  async function addRest(): Promise<void> {
    if (!missing || !assets) return;
    const charts = await missing();
    missing = null;
    assets = { ...assets, charts: [...assets.charts, ...charts] };
    // Whoever starts from now on has them all.
    const now = await starting?.catch(ignore);
    if (now) await Promise.all([now.bots.call('addCharts', [charts]), now.coach.call('addCharts', [charts])]);
  }

  /** Should a worker die over a question, the next one gets to answer it. */
  async function ask<R>(question: (team: Team) => Promise<R>): Promise<R> {
    const asked = await ready();
    try {
      return await question(asked);
    } catch (error) {
      if (!asked.isLost()) throw error;
      return question(await ready());
    }
  }

  /** For questions that every chart may be needed for. */
  async function askWithAll<R>(question: (team: Team) => Promise<R>): Promise<R> {
    await ready();
    await complete();
    return ask(question);
  }

  const syncBots: Brain['syncBots'] = (state, profiles, isReal = true) => {
    [rivals, counts] = [profiles, isReal];
    team?.bots.call('see', [publicPart(state, rivals, counts)]).catch(ignore);
  };

  const syncCoach: Brain['syncCoach'] = (state, profiles) => {
    seats = profiles;
    team?.coach.call('see', [state, seats]).catch(ignore);
  };

  return {
    async init(onStatus, table) {
      if (onStatus) listeners.add(onStatus);
      if (team) onStatus?.({ ready: true, progress: 1, error: null });
      try {
        await ready(table);
      } finally {
        if (onStatus) listeners.delete(onStatus);
      }
    },

    syncBots,
    syncCoach,
    sync(state, profiles, isReal) {
      syncBots(state, profiles, isReal);
      syncCoach(state, profiles);
    },

    async decide(state) {
      const started = performance.now();
      try {
        const { hole } = state.config.seats[state.toAct];
        return await inTime(ask(({ bots }) => bots.call('decide', [publicPart(state, rivals, counts), hole])));
      } catch (error) {
        // Somebody who has left the table does not wait for the answer.
        const isOvertaken = error instanceof Error && error.message === OVERTAKEN;
        if (!isOvertaken) console.error('A bot had to act without thinking.', error);
        const action = simplest(state);
        return { action, mix: [{ action, freq: 1 }], source: 'fallback', ms: performance.now() - started, lean: null } satisfies BotDecision;
      }
    },

    equity: (holes, board) => ask(({ coach }) => coach.call('odds', [holes, board])),
    hint: (state) => ask(({ coach }) => coach.call('hint', [state, seats])),
    review: (state, onDecision, who = seats) => ask(({ coach }) => coach.call('review', [state, who], onDecision)),
    chartIndex: () => askWithAll(({ coach }) => coach.call('chartIndex', [])),
    chart: (players, depth, line) => askWithAll(({ coach }) => coach.call('chart', [players, depth, line])),
    tendencies: (id) => ask(({ bots }) => bots.call('tendencies', [id])),

    async exportMemory() {
      memory = await ask(({ bots }) => bots.call('save', []));
      return JSON.stringify({ version: MEMORY_VERSION, players: toText(memory) });
    },

    async importMemory(json) {
      const bytes = readMemory(json);
      memory = bytes;
      await ask(({ bots }) => bots.call('restore', [bytes]));
    },

    setExploit(value) {
      strength = value;
      team?.bots.call('setStrength', [value]).catch(ignore);
    },

    dispose() {
      const last = starting;
      [team, starting] = [null, null];
      last?.then(({ close }) => close(), ignore);
    },
  };
}

/** Counts the seconds one by one, because the clock goes on while a phone sleeps. */
function inTime<T>(answer: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    let left = PATIENCE_SECONDS;
    const timer = setInterval(() => {
      if (--left === 0) reject(new Error('No answer in time.'));
    }, 1000);
    answer.then(resolve, reject).finally(() => clearInterval(timer));
  });
}

/** Free cards are taken, small bets are called, everything else is folded. */
function simplest(state: HandState): Action {
  const { check, call, fold, toCall } = legal(state) ?? {};
  const isCheap = toCall !== undefined && toCall <= 0.2 * state.pot;
  const action = check ?? (isCheap ? call : null) ?? fold ?? call;
  if (!action) throw new Error('Nobody has to act.');
  return action;
}

const toText = (bytes: Uint8Array): string => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));

function readMemory(json: string): Uint8Array {
  const saved: unknown = JSON.parse(json);
  const isKnown = typeof saved === 'object' && saved !== null && 'version' in saved && saved.version === MEMORY_VERSION;
  if (!isKnown || !('players' in saved) || typeof saved.players !== 'string') {
    throw new Error('This is not something the bots have remembered.');
  }
  return Uint8Array.from(atob(saved.players), (letter) => letter.charCodeAt(0));
}
