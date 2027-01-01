/** The way to a table through the relay that runs beside the page (see relay.ts). A static host has none. */
import { createStore, shallowEqual } from '@/store/createStore';
import type { Lines, Link, News, PeerId } from './link';
import type { FromRelay, RelayAnswer, StampedNews, ToRelay } from './relay';

const REPLACED: typeof import('./relay').REPLACED = 4000;
const QUIET: typeof import('./relay').QUIET = 4002;

/** What shows that somebody is back at a page that was quiet for long. */
const SIGNS = ['pointerdown', 'keydown'] as const;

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
  const isAsleep = createStore(false);
  const latest = new Map<PeerId, { readonly news: News; readonly at: number }>();
  const ears = new Set<Ear>();
  const timers = { attempt: createTimer(), retry: createTimer(), renewal: createTimer(), retirement: createTimer(), hiccup: createTimer(), beat: createTimer(), answer: createTimer(), breath: createTimer() };

  let link: Link | null = null;
  let socket: WebSocket | null = null;
  /** The connection that is to take the place of this one. */
  let next: WebSocket | null = null;
  /** The one whose place was taken. The relay closes it as soon as it knows. */
  let last: WebSocket | null = null;
  let newest: WebSocket | null = null;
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
    const open = [socket, next, last];
    socket = next = last = null;
    timers.renewal.stop();
    timers.attempt.stop();
    timers.beat.stop();
    timers.answer.stop();
    if (isJoined) timers.hiccup.start(patience.hiccup, goDown);
    isJoined = false;
    for (const line of open) line?.close();
  };

  const end = () => {
    isOver = true;
    hangUp();
    for (const timer of Object.values(timers)) timer.stop();
    document.removeEventListener('visibilitychange', onLook);
    window.removeEventListener('online', reconnect);
    wakeUp();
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
    wakeUp();
    timers.retry.stop();
    triedAt = Date.now();
    socket = open();
    timers.attempt.start(patience.attempt, () => fail(NO_WAY));
  };

  const open = (): WebSocket => {
    const line = new WebSocket(address);
    newest = line;
    line.onopen = () => line.send(hello);
    line.onmessage = ({ data }) => {
      const message = JSON.parse(data) as FromRelay;
      if (line === next) takeOver(message);
      if (line === socket) take(message);
    };
    line.onclose = ({ code }) => {
      if (line === next) giveUpRenewal();
      if (line !== socket) return;
      if (next) loseOne();
      // Otherwise it was replaced by a renewal of its own, which did not come through.
      else if (code === REPLACED && line === newest) end();
      else if (code === QUIET) fallAsleep();
      else fail(NO_WAY);
    };
    return line;
  };

  /** Opens another connection while this one still works, so that nobody notices when this one is cut. */
  const renew = () => {
    if (next) return;
    next = open();
    timers.renewal.start(patience.attempt, giveUpRenewal);
  };

  const takeOver = (message: FromRelay) => {
    if (message.kind !== 'joined') return giveUpRenewal();
    last = socket;
    socket = next;
    next = null;
    timers.renewal.stop();
    timers.retirement.start(patience.attempt, () => last?.close());
  };

  const giveUpRenewal = () => {
    const line = next;
    next = null;
    line?.close();
    if (socket) timers.renewal.start(patience.longestPause, renew);
    else fail(NO_WAY);
  };

  /** The old one is gone and the new one is not through yet. */
  const loseOne = () => {
    socket = null;
    timers.beat.stop();
    timers.answer.stop();
    timers.hiccup.start(patience.hiccup, goDown);
    isJoined = false;
  };

  const fallAsleep = () => {
    hangUp();
    timers.hiccup.stop();
    isAsleep.set(true);
    goDown();
    for (const sign of SIGNS) window.addEventListener(sign, attempt);
  };

  const wakeUp = () => {
    isAsleep.set(false);
    for (const sign of SIGNS) window.removeEventListener(sign, attempt);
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

  const hear = ({ from, shared, secret, at }: StampedNews) => {
    // Another relay may not have heard the latest yet.
    if (at < (latest.get(from)?.at ?? 0)) return;
    const news = { from, shared, secret };
    latest.set(from, { news, at });
    for (const ear of [...ears]) tellEar(ear, news);
  };

  const createLink = (me: PeerId): Link => ({
    me,
    present,
    isUp,
    isTold,
    isAsleep,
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
      for (const { news } of [...latest.values()]) tellEar(ear, news);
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
    else if (message.kind === 'renew') renew();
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
