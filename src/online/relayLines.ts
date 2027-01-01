/** The way to a table through the relay that runs beside the page (see relay.ts). A static host has none. */
import { createStore, shallowEqual } from '@/store/createStore';
import type { Lines, Link, News, PeerId } from './link';
import type { FromRelay, RelayAnswer, ToRelay } from './relay';

const REPLACED: typeof import('./relay').REPLACED = 4000;

/** Another one after every load of the page. */
const PAGE = crypto.getRandomValues(new Uint32Array(4)).join('-');

const PATIENCE = {
  /** For the answer whether there is a relay. */
  relay: 4000,
  /** For one attempt to join. */
  attempt: 6000,
  firstPause: 500,
  longestPause: 5000,
  /** So long nobody hears of a lost connection. */
  hiccup: 1500,
  /** After so much silence the page asks whether the connection still works. */
  beat: 5000,
  answer: 4000,
  /** Between two messages. The relay hangs up on those who never stop talking. */
  breath: 50,
};

export type Patience = typeof PATIENCE;

interface Ear {
  readonly listener: (news: News) => void;
}

function createTimer() {
  let id: ReturnType<typeof setTimeout> | undefined;
  const stop = () => clearTimeout(id);
  const start = (ms: number, act: () => void) => {
    stop();
    id = setTimeout(act, ms);
  };
  return { start, stop };
}

const NO_WAY = 'There is no way to the table.';

const write = (message: ToRelay): string => JSON.stringify(message);
const sizeOf = (text: string): number => new TextEncoder().encode(text).length;

function openLink(address: string, hello: string, patience: Patience, resolve: (link: Link) => void, reject: (reason: Error) => void): void {
  const present = createStore<readonly PeerId[]>([]);
  const isUp = createStore(false);
  const isTold = createStore(true);
  const latest = new Map<PeerId, News>();
  const ears = new Set<Ear>();
  const timers = { attempt: createTimer(), retry: createTimer(), hiccup: createTimer(), beat: createTimer(), answer: createTimer(), breath: createTimer() };

  let link: Link | null = null;
  let socket: WebSocket | null = null;
  let isJoined = false;
  let isOver = false;
  let longest = 0;
  let triedAt = 0;
  let heardAt = 0;
  let pause = patience.firstPause;
  let told: string | null = null;
  let isToldLater = false;
  let toldAt = -Infinity;

  const setPresent = (next: readonly PeerId[]) => {
    if (!shallowEqual(present.get(), next)) present.set(next);
  };

  const goDown = () => {
    isUp.set(false);
    setPresent(link ? [link.me] : []);
  };

  const hangUp = () => {
    const last = socket;
    socket = null;
    timers.attempt.stop();
    timers.beat.stop();
    timers.answer.stop();
    if (isJoined) timers.hiccup.start(patience.hiccup, goDown);
    isJoined = false;
    last?.close();
  };

  const end = () => {
    isOver = true;
    hangUp();
    for (const timer of Object.values(timers)) timer.stop();
    document.removeEventListener('visibilitychange', onLook);
    window.removeEventListener('online', reconnect);
    ears.clear();
    goDown();
  };

  const fail = (why: string) => {
    hangUp();
    if (link) {
      timers.retry.start(pause, attempt);
      pause = Math.min(pause * 2, patience.longestPause);
    } else {
      end();
      reject(new Error(why));
    }
  };

  const attempt = () => {
    hangUp();
    timers.retry.stop();
    triedAt = Date.now();
    const line = new WebSocket(address);
    socket = line;
    timers.attempt.start(patience.attempt, () => fail(NO_WAY));
    line.onopen = () => line.send(hello);
    line.onmessage = ({ data }) => {
      if (line === socket) take(JSON.parse(data) as FromRelay);
    };
    line.onclose = ({ code }) => {
      if (line !== socket) return;
      if (code === REPLACED) end();
      else fail(NO_WAY);
    };
  };

  /** The page may have slept, or the network is another one. A connection that seems to be there often is not. */
  function reconnect() {
    const isJustTrying = socket && !isJoined && Date.now() - triedAt < patience.firstPause;
    if (!isJustTrying) attempt();
  }

  function onLook() {
    if (document.visibilityState !== 'visible') return;
    if (isJoined && Date.now() - heardAt < patience.beat + patience.answer) ask();
    else reconnect();
  }

  const ask = () => {
    socket?.send(write({ kind: 'ping' }));
    timers.answer.start(patience.answer, attempt);
  };

  const sayNow = () => {
    isToldLater = false;
    if (!isJoined || told === null) return;
    toldAt = performance.now();
    socket?.send(told);
    isTold.set(true);
  };

  const saySoon = () => {
    if (!isJoined || isToldLater) return;
    isToldLater = true;
    const wait = toldAt + patience.breath - performance.now();
    if (wait > 0) timers.breath.start(wait, sayNow);
    else queueMicrotask(() => isToldLater && sayNow());
  };

  const tellEar = (ear: Ear, news: News) => {
    if (!ears.has(ear)) return;
    try {
      ear.listener(news);
    } catch (error) {
      console.error('What another device told could not be used.', error);
    }
  };

  const hear = ({ from, shared, secret }: News) => {
    const news = { from, shared, secret };
    latest.set(from, news);
    for (const ear of [...ears]) tellEar(ear, news);
  };

  const createLink = (me: PeerId): Link => ({
    me,
    present,
    isUp,
    isTold,
    tell(shared, secrets) {
      if (isOver) return;
      const text = write({ kind: 'tell', shared, secrets });
      if (sizeOf(text) > longest) throw new RangeError('This is too much to tell at once.');
      told = text;
      isTold.set(false);
      saySoon();
    },
    hear(listener) {
      const ear = { listener };
      if (!isOver) ears.add(ear);
      for (const news of [...latest.values()]) tellEar(ear, news);
      return () => {
        ears.delete(ear);
      };
    },
    leave() {
      if (isOver) return;
      if (isToldLater) sayNow();
      end();
    },
  });

  const sitDown = (message: FromRelay & { kind: 'joined' }) => {
    isJoined = true;
    longest = message.longest;
    pause = patience.firstPause;
    timers.attempt.stop();
    timers.hiccup.stop();
    if (!link) {
      link = createLink(message.me);
      document.addEventListener('visibilitychange', onLook);
      window.addEventListener('online', reconnect);
      resolve(link);
    }
    saySoon();
    setPresent(message.present);
    message.news.forEach(hear);
    if (isJoined) isUp.set(true);
  };

  const take = (message: FromRelay) => {
    heardAt = Date.now();
    timers.answer.stop();
    timers.beat.start(patience.beat, ask);
    if (message.kind === 'joined') sitDown(message);
    else if (message.kind === 'refused') fail(message.why);
    else if (message.kind === 'present') setPresent(message.present);
    else if (message.kind === 'news') hear(message);
  };

  attempt();
}

/** `relay` is the address that answers for it, and `host` where other devices find this page, if not at the same one. */
export function relayLines(relay: URL, options: Partial<Patience> = {}, host = relay.hostname): Lines {
  const address = relay.href.replace(/^http/, 'ws');
  return {
    invitation(code) {
      const page = new URL(`#friends/${code}`, location.href);
      page.hostname = host;
      return page.href;
    },
    connect: (code, key) =>
      new Promise((resolve, reject) => {
        openLink(address, write({ kind: 'join', code, key, page: PAGE }), { ...PATIENCE, ...options }, resolve, reject);
      }),
  };
}

function readAnswer(text: string): Partial<RelayAnswer> {
  try {
    return (JSON.parse(text) as RelayAnswer | null) ?? {};
  } catch {
    return {};
  }
}

/** Null when this page has no way to connect devices. Rejects when nobody answers, which can be different in a moment. */
export async function findLines(options: Partial<Patience> = {}): Promise<Lines | null> {
  if (window.tableLines) return window.tableLines.catch(() => null);
  const relay = new URL('./online', location.href);
  const answer = await fetch(relay, { cache: 'no-store', signal: AbortSignal.timeout(options.relay ?? PATIENCE.relay) });
  const { relay: version, host } = readAnswer(await answer.text());
  return version === 1 ? relayLines(relay, options, host) : null;
}
