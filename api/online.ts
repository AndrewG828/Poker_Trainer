/** The relay for tables with friends, as Vercel runs it (see vercel.json). */
import { AsyncLocalStorage } from 'node:async_hooks';
import { createServer } from 'node:http';
import { getCache, waitUntil } from '@vercel/functions';
import { attachRelay } from '../src/online/relay.ts';
import type { Shelf } from '../src/online/sharing.ts';

const MINUTE = 60_000;
const KEEP_MINUTES = 10;

/** The cache belongs to the request that asks for it, and the relay reads it from timers that belong to none. */
function openShelf(): Shelf {
  const inRequest = AsyncLocalStorage.snapshot();
  const cache = getCache();
  const hold = <T>(start: () => Promise<T>): Promise<T> =>
    inRequest(() => {
      const work = start();
      waitUntil(work);
      return work;
    });
  return {
    get: (key) => hold(() => cache.get(key)),
    set: (key, value) => hold(() => cache.set(key, value, { ttl: KEEP_MINUTES * 60 })),
  };
}

const server = createServer((request, response) => relay.answer(request, response, () => response.writeHead(404).end()));
const relay = attachRelay(server, {
  openShelf,
  keepMs: KEEP_MINUTES * MINUTE,
  // Vercel cuts every connection after five minutes, and counts the hours that somebody is connected.
  lifeMs: 4 * MINUTE,
  quietMs: 20 * MINUTE,
});

export default server;
