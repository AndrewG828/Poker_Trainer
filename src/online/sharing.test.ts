import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { KEY_IN_USE, type News, type PeerId } from './link';
import { attachRelay, QUIET, REPLACED, type FromRelay, type Relay, type RelayOptions } from './relay';
import type { Pace, Shelf } from './sharing';

const QUICK: Partial<Pace> = { alone: 40, together: 20, busy: 8, calm: 50, hurry: 3, beat: 60, refresh: 400, silence: 250, firstSilence: 120, answer: 100 };

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const soon = (check: () => void) => vi.waitFor(check, { interval: 3, timeout: 3000 });

/** A cache somewhere else: it takes its time, and can be out of order. */
class SlowShelf implements Shelf {
  readonly sheets = new Map<string, string>();
  writes = 0;
  isBroken = false;

  async get(key: string) {
    await this.travel();
    const text = this.sheets.get(key);
    return text === undefined ? null : (JSON.parse(text) as unknown);
  }

  async set(key: string, value: unknown) {
    const text = JSON.stringify(value);
    await this.travel();
    this.writes++;
    this.sheets.set(key, text);
  }

  private async travel() {
    if (this.isBroken) throw new Error('out of order');
    await pause(Math.random() * 4);
  }
}

interface House {
  readonly server: Server;
  readonly relay: Relay;
}

let shelf = new SlowShelf();
const houses: House[] = [];
const guests: Guest[] = [];

/** Relays that the host has put to sleep without asking. */
const frozen = new Set<number>();

function shelfFor(house: number): Shelf {
  const own = shelf;
  const orNever = <T>(work: () => Promise<T>) => (frozen.has(house) ? new Promise<never>(() => {}) : work());
  return { get: (key) => orNever(() => own.get(key)), set: (key, value) => orNever(() => own.set(key, value)) };
}

async function build(count: number, options: RelayOptions = {}) {
  for (let n = 0; n < count; n++) {
    const server = createServer();
    const relay = attachRelay(server, { beatMs: 100, answerMs: 200, openShelf: () => shelfFor(n), pace: QUICK, ...options });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    houses.push({ server, relay });
  }
}

class Guest {
  readonly socket: WebSocket;
  readonly news: News[] = [];
  /** Everything that was said about who is there. */
  readonly seen: (readonly PeerId[])[] = [];
  code: number | null = null;
  me: PeerId = '';
  why = '';
  renewals = 0;

  constructor(
    house: number,
    readonly key: string,
    readonly page = `page of ${key}`,
    code = 'KQ7',
  ) {
    this.socket = new WebSocket(`ws://127.0.0.1:${(houses[house].server.address() as AddressInfo).port}/online`);
    this.socket.on('open', () => this.socket.send(JSON.stringify({ kind: 'join', code, key, page })));
    this.socket.on('message', (data) => this.take(JSON.parse(String(data)) as FromRelay));
    this.socket.on('close', (reason) => (this.code = reason));
    this.socket.on('error', () => {});
    guests.push(this);
  }

  private take(message: FromRelay) {
    if (message.kind === 'joined') {
      this.me = message.me;
      this.news.push(...message.news);
    }
    if (message.kind === 'joined' || message.kind === 'present') this.seen.push(message.present);
    if (message.kind === 'news') this.news.push(message);
    if (message.kind === 'refused') this.why = message.why;
    if (message.kind === 'renew') this.renewals++;
  }

  get isAskedToRenew() {
    return this.renewals > 0;
  }

  tell(shared: unknown, secrets?: Record<PeerId, unknown>) {
    this.socket.send(JSON.stringify({ kind: 'tell', shared, secrets }));
  }

  latest(from: Guest) {
    return this.news.findLast((news) => news.from === from.me);
  }
}

async function join(...how: ConstructorParameters<typeof Guest>) {
  const guest = new Guest(...how);
  await soon(() => expect([guest.me, guest.why, guest.code]).toEqual([expect.stringMatching(/./), '', null]));
  return guest;
}

const names = (...of: Guest[]) => [...new Set(of.map(({ me }) => me))].sort();
const sees = (guest: Guest, ...others: Guest[]) => soon(() => expect(guest.seen.at(-1)).toEqual(names(guest, ...others)));

afterEach(async () => {
  vi.restoreAllMocks();
  for (const { socket } of guests.splice(0)) socket.terminate();
  for (const { server, relay } of houses.splice(0)) {
    relay.close();
    server.close();
    server.closeAllConnections();
  }
  frozen.clear();
  await pause(20);
  shelf = new SlowShelf();
});

describe('a table at two relays', () => {
  it('is one table: who is there, what they tell, and what is meant for one alone', async () => {
    await build(2);
    const [anna, cleo] = [await join(0, 'anna'), await join(0, 'cleo')];
    anna.tell('hello', { [cleo.me]: 'for cleo' });
    const ben = await join(1, 'ben');
    // Everything is there from the first moment, so that nobody seems to be missing.
    expect(ben.seen).toEqual([names(anna, ben, cleo)]);
    expect(ben.latest(anna)).toEqual({ kind: 'news', at: expect.any(Number), from: anna.me, shared: 'hello' });
    await sees(anna, ben, cleo);
    ben.tell('raise', { [anna.me]: 'psst' });
    await soon(() => expect(anna.latest(ben)).toEqual({ kind: 'news', at: expect.any(Number), from: ben.me, shared: 'raise', secret: 'psst' }));
    await soon(() => expect(cleo.latest(ben)).toEqual({ kind: 'news', at: expect.any(Number), from: ben.me, shared: 'raise' }));
    anna.tell('call', { [ben.me]: 'for ben', [cleo.me]: 'for cleo' });
    await soon(() => expect(ben.latest(anna)).toMatchObject({ shared: 'call', secret: 'for ben' }));
    ben.socket.close();
    await sees(anna, cleo);
  });

  it('keeps somebody whose new connection leads to the other one, and nobody notices', async () => {
    await build(2);
    const [anna, ben] = [await join(0, 'anna'), await join(0, 'ben')];
    await sees(anna, ben);
    ben.tell('before');
    const again = await join(1, 'ben');
    await soon(() => expect(ben.code).toBe(REPLACED));
    again.tell('after');
    await soon(() => expect(anna.latest(again)?.shared).toBe('after'));
    await pause(100);
    expect(anna.seen.slice(1)).toEqual([names(anna, ben)]);
    expect(again.seen).toEqual([names(anna, ben)]);
  });

  it.each([0, 60, 200])('hears at once of the others when somebody comes back to one that was left %i ms ago', async (gap) => {
    await build(2, { pace: { ...QUICK, silence: 3000, firstSilence: 2000, beat: 1500 } });
    const anna = await join(0, 'anna');
    const first = await join(1, 'ben');
    await sees(anna, first);
    first.socket.close();
    await sees(anna);
    await pause(gap);
    const startedAt = performance.now();
    const again = await join(1, 'ben', 'another page');
    expect(performance.now() - startedAt).toBeLessThan(700);
    expect(again.seen).toEqual([names(anna, again)]);
    await sees(anna, again);
  });

  it('keeps somebody who comes back to the other one after the first has gone down', async () => {
    await build(2);
    const [anna, ben] = [await join(0, 'anna'), await join(1, 'ben')];
    await sees(anna, ben);
    ben.tell('still here');
    await soon(() => expect(anna.latest(ben)).toBeDefined());
    houses[1].relay.close();
    const again = await join(0, 'ben');
    await sees(anna, again);
    await pause(400);
    await sees(anna, again);
  });

  it('misses a relay that stops without a word', async () => {
    await build(3);
    const [anna, ben] = [await join(0, 'anna'), await join(1, 'ben')];
    await sees(anna, ben);
    frozen.add(1);
    await sees(anna);
    // Whoever comes now does not hear of anybody who is gone.
    const cleo = await join(2, 'cleo');
    expect(cleo.seen).toEqual([names(anna, cleo)]);
  });

  it('refuses a key that is in use on a page at the other one, and not one that was given back just now', async () => {
    await build(2);
    const anna = await join(0, 'anna');
    const second = new Guest(1, 'anna', 'another page');
    await soon(() => expect(second.why).toBe(KEY_IN_USE));
    expect(anna.code).toBeNull();
    anna.socket.close();
    const third = await join(1, 'anna', 'a third page');
    expect(third.seen.at(-1)).toEqual([third.me]);
  });

  it('remembers the last words of somebody when nobody was there to hear them', async () => {
    await build(3);
    const ben = await join(1, 'ben');
    ben.tell('goodbye');
    await pause(20);
    ben.socket.close();
    await pause(60);
    const anna = await join(2, 'anna');
    expect(anna.news).toMatchObject([{ from: ben.me, shared: 'goodbye' }]);
    expect(anna.seen).toEqual([[anna.me]]);
  });
});

it('asks for a new connection before the host cuts the old one', async () => {
  await build(1, { lifeMs: 60, beatMs: 20 });
  const anna = await join(0, 'anna');
  expect(anna.isAskedToRenew).toBe(false);
  await soon(() => expect(anna.isAskedToRenew).toBe(true));
  expect(anna.code).toBeNull();
});

describe('friends at several relays', () => {
  /** Does what the page does, and the host sends it wherever it likes. */
  async function wander(guest: Guest, house: () => number): Promise<Guest> {
    while (!guest.isAskedToRenew) await pause(5);
    const next = await join(house(), guest.key, guest.page);
    await soon(() => expect(guest.code).toBe(REPLACED));
    return next;
  }

  it('come to the one where most of them are, and then hardly anything is written down', async () => {
    await build(3, { beatMs: 80 });
    const [anna, ben] = [await join(0, 'anna'), await join(0, 'ben')];
    let [cleo, dora] = await Promise.all([join(1, 'cleo'), join(2, 'dora')]);
    for (const guest of [anna, ben, cleo, dora]) await sees(guest, anna, ben, cleo, dora);
    let tries = 0;
    [cleo, dora] = await Promise.all([wander(cleo, () => 2), wander(dora, () => 0)]);
    cleo = await wander(cleo, () => [1, 0][Math.min(1, tries++)]);
    if (tries === 1) cleo = await wander(cleo, () => 0);
    for (const guest of [anna, ben, cleo, dora]) await sees(guest, anna, ben, cleo, dora);
    await pause(400);
    const before = shelf.writes;
    await pause(400);
    expect(shelf.writes - before).toBeLessThanOrEqual(1);
    expect([anna, ben, cleo, dora].map(({ isAskedToRenew, code }) => [isAskedToRenew, code])).toEqual(Array(4).fill([false, null]));
  });

  it('are asked less and less often when it is in vain', async () => {
    await build(2, { gatherMs: 400 });
    const guests = [await join(0, 'anna'), await join(1, 'ben')];
    await pause(1500);
    const [home, away] = guests.sort((a, b) => a.renewals - b.renewals);
    expect(home.renewals).toBe(0);
    expect(away.renewals).toBeGreaterThanOrEqual(3);
    expect(away.renewals).toBeLessThanOrEqual(5);
  });
});

describe('a quiet table', () => {
  it('is put down, even if its connections are renewed again and again', async () => {
    await build(2, { quietMs: 400, beatMs: 100 });
    let [anna, ben] = [await join(0, 'anna'), await join(1, 'ben')];
    anna.tell('your turn');
    const startedAt = performance.now();
    for (let n = 1; anna.code !== QUIET && ben.code !== QUIET && n < 40; n++) {
      await pause(40);
      const next = new Guest(n % 2, 'anna');
      await soon(() => expect(next.me !== '' || anna.code !== null).toBe(true));
      if (next.me) (anna = next).tell('your turn');
      else break;
    }
    await soon(() => expect([anna.code, ben.code]).toEqual([QUIET, QUIET]));
    expect(performance.now() - startedAt).toBeGreaterThan(380);
    ben = await join(0, 'ben');
    ben.tell('back');
    await pause(150);
    expect(ben.code).toBeNull();
  });

  it('stays as long as somebody has something new to tell', async () => {
    await build(1, { quietMs: 120, beatMs: 30 });
    const [anna, ben] = [await join(0, 'anna'), await join(0, 'ben')];
    for (let n = 0; n < 10; n++) {
      await pause(40);
      anna.tell(n);
    }
    expect([anna.code, ben.code]).toEqual([null, null]);
  });
});

describe('the shelf', () => {
  it('is hardly used while one relay has all there is', async () => {
    await build(1);
    const [anna, ben] = [await join(0, 'anna'), await join(0, 'ben')];
    for (let n = 0; n < 30; n++) {
      anna.tell(n);
      await pause(10);
    }
    await soon(() => expect(ben.latest(anna)?.shared).toBe(29));
    expect(shelf.writes).toBeLessThanOrEqual(2);
    expect([...shelf.sheets.values()].join()).not.toContain(anna.me);
  });

  it.each(['fails', 'never answers'])('can be out of order, and then each relay goes on alone: it %s', async (how) => {
    await build(1);
    if (how === 'fails') shelf.isBroken = true;
    else frozen.add(0);
    const [anna, ben] = [await join(0, 'anna'), await join(0, 'ben')];
    await sees(anna, ben);
    anna.tell('hello');
    await soon(() => expect(ben.latest(anna)?.shared).toBe('hello'));
  });
});

it('leaves everybody with the same picture after a storm', async () => {
  await build(4);
  let seed = 11;
  const random = (below: number) => (seed = (seed * 48271) % 2147483647) % below;
  const keys = ['anna', 'ben', 'cleo', 'dora', 'emil', 'finn'];
  const here = new Map<string, Guest>();
  const told = new Map<string, number>();
  const ids = new Map<string, PeerId>();
  for (let step = 0; step < 220; step++) {
    const key = keys[random(keys.length)];
    const guest = here.get(key);
    const house = random(4);
    const kind = random(10);
    if (!guest) {
      const next = await join(house, key, `page ${step}`);
      here.set(key, next);
      ids.set(key, next.me);
      if (told.has(key)) next.tell(told.get(key));
    } else if (kind === 0) {
      here.delete(key);
      guest.socket.close();
      await soon(() => expect(guest.code).not.toBeNull());
    } else if (kind < 3) {
      const next = await join(house, key, guest.page);
      here.set(key, next);
      if (told.has(key)) next.tell(told.get(key), Object.fromEntries([...ids.values()].map((id) => [id, `for ${id}`])));
    } else {
      told.set(key, step);
      guest.tell(step, Object.fromEntries([...ids.values()].map((id) => [id, `for ${id}`])));
    }
    await pause(random(12));
  }
  const all = [...here.values()];
  expect(all.length).toBeGreaterThan(2);
  for (const guest of all) {
    await sees(guest, ...all);
    for (const other of all) if (other !== guest && told.has(other.key)) await soon(() => expect(guest.latest(other)?.shared).toBe(told.get(other.key)));
  }
  for (const guest of guests) {
    const secrets = guest.news.flatMap(({ secret }) => (secret === undefined ? [] : [secret]));
    expect(secrets.every((secret) => secret === `for ${guest.me}`)).toBe(true);
    // Never something older after something newer.
    for (const id of ids.values()) {
      const numbers = guest.news.filter(({ from }) => from === id).map(({ shared }) => shared as number);
      expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    }
  }
});
