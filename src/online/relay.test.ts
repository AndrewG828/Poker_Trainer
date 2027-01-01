import { once } from 'node:events';
import { createServer, get, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket, WebSocketServer, type ClientOptions } from 'ws';
import { KEY_IN_USE, type PeerId } from './link';
import { attachRelay, REPLACED, type FromRelay, type Relay, type RelayOptions } from './relay';

type Heard<Kind> = Extract<FromRelay, { kind: Kind }>;

let server: Server;
let relay: Relay;
let guests: Guest[];

const address = () => `127.0.0.1:${(server.address() as AddressInfo).port}`;

async function open(options: RelayOptions = {}) {
  server = createServer((request, response) => relay.answer(request, response, () => response.writeHead(404).end('nothing')));
  relay = attachRelay(server, options);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
}

/** A device that does exactly what the test says, right or wrong. */
class Guest {
  readonly texts: string[] = [];
  readonly socket: WebSocket;
  code: number | null = null;
  me: PeerId = '';

  constructor(options: ClientOptions = {}, path = '/online') {
    this.socket = new WebSocket(`ws://${address()}${path}`, options);
    this.socket.on('message', (data) => this.texts.push(String(data)));
    this.socket.on('close', (code) => (this.code = code));
    this.socket.on('error', () => {});
    guests.push(this);
  }

  heard<Kind extends FromRelay['kind']>(kind: Kind): Heard<Kind>[] {
    return this.texts.map((text) => JSON.parse(text) as FromRelay).filter((message): message is Heard<Kind> => message.kind === kind);
  }

  async next<Kind extends FromRelay['kind']>(kind: Kind, count = 1): Promise<Heard<Kind>> {
    await vi.waitFor(() => expect(this.heard(kind).length).toBeGreaterThanOrEqual(count), { interval: 2 });
    return this.heard(kind)[count - 1];
  }

  say(message: unknown) {
    this.socket.send(typeof message === 'string' ? message : JSON.stringify(message));
  }

  tell(shared: unknown, secrets?: Record<PeerId, unknown>) {
    this.say({ kind: 'tell', shared, secrets });
  }

  /** Comes back when the relay has dealt with everything said so far. */
  async settled() {
    const count = this.heard('pong').length + 1;
    this.say({ kind: 'ping' });
    await this.next('pong', count);
  }

  async gone(): Promise<number> {
    await vi.waitFor(() => expect(this.code).not.toBeNull(), { interval: 2 });
    return this.code!;
  }

  get present(): readonly PeerId[] {
    return [...this.heard('joined'), ...this.heard('present')].at(-1)!.present;
  }
}

async function knock(key: string, { code = 'KQ7', page = `page of ${key}`, options = {} as ClientOptions } = {}) {
  const guest = new Guest(options);
  await once(guest.socket, 'open');
  guest.say({ kind: 'join', code, key, page });
  return guest;
}

async function join(...how: Parameters<typeof knock>) {
  const guest = await knock(...how);
  guest.me = (await guest.next('joined')).me;
  return guest;
}

const names = (...of: Guest[]) => of.map(({ me }) => me).sort();
const seesOnly = (guest: Guest, ...others: Guest[]) => vi.waitFor(() => expect(guest.present).toEqual(names(guest, ...others)), { interval: 2 });

beforeEach(async () => {
  guests = [];
  await open();
});

afterEach(async () => {
  vi.restoreAllMocks();
  for (const { socket } of guests) socket.terminate();
  relay.close();
  server.close();
  await once(server, 'close');
});

describe('what is told', () => {
  it('reaches everybody else at the table, and each secret only the one it is for', async () => {
    const [anna, ben, cleo] = [await join('anna'), await join('ben'), await join('cleo')];
    const elsewhere = await join('dora', { code: 'OTHER' });
    anna.tell({ street: 'flop' }, { [ben.me]: 'two aces', [cleo.me]: ['two', 'kings'], nobody: 'two queens' });
    expect(await ben.next('news')).toEqual({ kind: 'news', at: expect.any(Number), from: anna.me, shared: { street: 'flop' }, secret: 'two aces' });
    expect(await cleo.next('news')).toEqual({ kind: 'news', at: expect.any(Number), from: anna.me, shared: { street: 'flop' }, secret: ['two', 'kings'] });
    await Promise.all([anna.settled(), elsewhere.settled()]);
    expect(ben.texts.join()).not.toMatch(/kings|queens/);
    expect(cleo.texts.join()).not.toMatch(/aces|queens/);
    expect(anna.texts.join() + elsewhere.texts.join()).not.toMatch(/flop|aces|kings|queens/);
  });

  it('waits for those who come later, with the secret for them', async () => {
    const anna = await join('anna');
    const ben = await join('ben');
    ben.socket.close();
    await seesOnly(anna);
    anna.tell('old', { [ben.me]: 'old secret' });
    anna.tell('new', { [ben.me]: 'for ben' });
    await anna.settled();
    const cleo = await join('cleo');
    expect((await cleo.next('joined')).news).toEqual([{ kind: 'news', at: expect.any(Number), from: anna.me, shared: 'new' }]);
    const again = await join('ben');
    expect((await again.next('joined')).news).toEqual([{ kind: 'news', at: expect.any(Number), from: anna.me, shared: 'new', secret: 'for ben' }]);
    expect(cleo.texts.join()).not.toContain('for ben');
    expect(cleo.texts.join() + again.texts.join()).not.toContain('old');
  });

  it('never gives a secret to anybody else, whoever comes and goes', async () => {
    const keys = ['anna', 'ben', 'cleo', 'dora', 'emil'];
    const ids = await Promise.all(keys.map(async (key) => (await join(key, { code: 'IDS' })).me));
    const here = new Map<string, Guest>();
    const all: Guest[] = [];
    let seed = 7;
    const random = (below: number) => (seed = (seed * 48271) % 2147483647) % below;
    for (let step = 0; step < 150; step++) {
      const key = keys[random(keys.length)];
      const guest = here.get(key);
      if (!guest) {
        here.set(key, await join(key));
        all.push(here.get(key)!);
      } else if (random(4) === 0) {
        guest.socket.close();
        await guest.gone();
        here.delete(key);
      } else {
        guest.tell(step, Object.fromEntries(ids.filter(() => random(3) > 0).map((id) => [id, `for ${id}`])));
        await guest.settled();
      }
    }
    const secrets = all.flatMap((guest) => (guest.texts.join().match(/for \w+/g) ?? []).map((secret) => secret === `for ${guest.me}`));
    expect(secrets.length).toBeGreaterThan(50);
    expect(secrets).not.toContain(false);
  });

  it('comes from the one who told it, whatever the message claims', async () => {
    const [anna, ben] = [await join('anna'), await join('ben')];
    ben.say({ kind: 'tell', shared: 'fold', from: anna.me, me: anna.me, key: 'anna' });
    const cleo = await join('cleo');
    expect((await anna.next('news')).from).toBe(ben.me);
    expect((await cleo.next('joined')).news.map(({ from }) => from)).toEqual([ben.me]);
  });

  it('is kept for a while after somebody has gone, and then forgotten', async () => {
    relay.close();
    relay = attachRelay(server, { beatMs: 20, keepMs: 100 });
    const anna = await join('anna');
    anna.tell('my deal');
    await anna.settled();
    anna.socket.terminate();
    await anna.gone();
    expect((await (await join('ben')).next('joined')).news).toMatchObject([{ from: anna.me, shared: 'my deal' }]);
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect((await (await join('cleo')).next('joined')).news).toEqual([]);
  });
});

describe('who is present', () => {
  it('is known to everybody at once', async () => {
    const anna = await join('anna');
    const ben = await join('ben');
    await seesOnly(anna, ben);
    expect(ben.present).toEqual(names(anna, ben));
    anna.socket.close();
    await seesOnly(ben);
  });

  it('is known by a name that says nothing about the key', async () => {
    const [anna, ben] = [await join('anna'), await join('ben')];
    anna.tell('hello', { [ben.me]: 'psst' });
    await ben.next('news');
    expect(ben.texts.join()).not.toContain('anna');
    expect((await join('anna', { code: 'OTHER' })).me).toBe(anna.me);
    expect(ben.me).not.toBe(anna.me);
  });

  it('finds the same table with small letters', async () => {
    const anna = await join('anna', { code: 'kq7' });
    const ben = await join('ben', { code: 'KQ7' });
    await seesOnly(anna, ben);
  });

  it('no longer counts a device that is silent, and keeps one that only listens', async () => {
    relay.close();
    relay = attachRelay(server, { beatMs: 25 });
    const anna = await join('anna');
    const asleep = await join('ben', { options: { autoPong: false } });
    await seesOnly(anna, asleep);
    await seesOnly(anna);
    expect(await asleep.gone()).toBe(1006);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(anna.code).toBeNull();
  });

  it('does not wait for ever for somebody who says nothing', async () => {
    relay.close();
    relay = attachRelay(server, { beatMs: 10 });
    expect(await new Guest().gone()).toBe(1006);
  });
});

describe('the same key twice', () => {
  it('replaces the connection of the same page, and nobody notices', async () => {
    const anna = await join('anna');
    const ben = await join('ben');
    await seesOnly(anna, ben);
    ben.tell('before');
    await anna.next('news');
    const count = anna.texts.length;
    const again = await join('ben');
    expect(await ben.gone()).toBe(REPLACED);
    again.tell('after');
    expect((await anna.next('news', 2)).shared).toBe('after');
    expect(anna.texts).toHaveLength(count + 1);
    expect(again.present).toEqual(names(anna, ben));
  });

  it('is refused to another page as long as the first one answers', async () => {
    const anna = await join('anna');
    const other = await knock('anna', { page: 'another page' });
    expect((await other.next('refused')).why).toBe(KEY_IN_USE);
    await other.gone();
    await anna.settled();
    expect(anna.present).toEqual([anna.me]);
  });

  it('goes to another page when the first one no longer answers', async () => {
    relay.close();
    relay = attachRelay(server, { answerMs: 30 });
    const ben = await join('ben');
    const asleep = await join('anna', { options: { autoPong: false } });
    asleep.tell('my deal');
    await ben.next('news');
    const awake = await join('anna', { page: 'another page' });
    expect(awake.me).toBe(asleep.me);
    expect(await asleep.gone()).toBe(1006);
    await seesOnly(ben, awake);
  });

  it('goes to another page at once when the first one has just closed', async () => {
    const first = await join('anna', { options: { autoPong: false } });
    const startedAt = performance.now();
    const second = await knock('anna', { page: 'another page' });
    first.socket.terminate();
    await second.next('joined');
    expect(performance.now() - startedAt).toBeLessThan(1000);
  });
});

describe('limits', () => {
  it('lets twelve sit at a table, and forgets those who have gone when a place is needed', async () => {
    const twelve = await Promise.all(Array.from({ length: 12 }, (_, n) => join(`key ${n}`)));
    expect((await (await knock('one more')).next('refused')).why).toBe('This table is full.');
    for (const guest of [twelve[4], twelve[2]]) {
      guest.tell(guest.me);
      await guest.settled();
      guest.socket.close();
      await vi.waitFor(() => expect(twelve[0].present).not.toContain(guest.me), { interval: 2 });
    }
    const { news } = await (await join('one more')).next('joined');
    expect(news.map(({ from }) => from)).toEqual([twelve[2].me]);
  });

  it('has room for 500 tables, and for new ones when the old are empty', async () => {
    const all = await Promise.all(Array.from({ length: 500 }, (_, n) => join('anna', { code: `T${n}` })));
    const more = await knock('anna', { code: 'MORE' });
    expect((await more.next('refused')).why).toBe('There are too many tables right now.');
    await join('ben', { code: 'T7' });
    all[8].socket.close();
    await all[8].gone();
    await join('anna', { code: 'MORE' });
  });

  it('hangs up on somebody who never stops talking, and not on somebody quick', async () => {
    const [anna, ben] = [await join('anna'), await join('ben')];
    for (let n = 0; n < 40; n++) anna.tell(n);
    await anna.settled();
    for (let n = 0; n < 200; n++) ben.tell(n);
    expect(await ben.gone()).toBe(1008);
    await seesOnly(anna);
  });

  it('counts knocking as talking', async () => {
    const guest = await join('mallory');
    for (let n = 0; n < 200; n++) guest.socket.ping();
    expect(await guest.gone()).toBe(1008);
  });
});

describe('hostile guests', () => {
  const joining = (change: object) => ({ kind: 'join', code: 'KQ7', key: 'mallory', page: 'page', ...change });

  it.each([
    ['no JSON', 'hello'],
    ['nothing', ''],
    ['null', 'null'],
    ['a list', []],
    ['an unknown kind', { kind: 'constructor' }],
    ['telling before joining', { kind: 'tell', shared: 1 }],
    ['asking before joining', { kind: 'ping' }],
    ['no code', joining({ code: undefined })],
    ['a code that is too long', joining({ code: 'A'.repeat(13) })],
    ['a code with other signs', joining({ code: '../KQ7' })],
    ['a code with a line break', joining({ code: 'KQ7\n' })],
    ['an empty key', joining({ key: '' })],
    ['a key that is no text', joining({ key: { toString: 'x' } })],
    ['a key that is too long', joining({ key: 'k'.repeat(201) })],
    ['no page', joining({ page: 5 })],
  ])('are sent away for %s', async (_, message) => {
    const anna = await join('anna');
    const guest = new Guest();
    await once(guest.socket, 'open');
    guest.say(message);
    expect(await guest.gone()).toBe(1008);
    await anna.settled();
    expect(anna.texts).toHaveLength(2);
  });

  it.each([
    ['joining twice', joining({ code: 'OTHER' }), 1008],
    ['secrets that are a list', { kind: 'tell', shared: 1, secrets: ['a'] }, 1008],
    ['secrets that are a text', { kind: 'tell', shared: 1, secrets: 'all' }, 1008],
    ['endless nesting', `{"kind":"tell","shared":${'['.repeat(16_000)}${']'.repeat(16_000)}}`, 1008],
    ['a message that is too long', { kind: 'tell', shared: 'x'.repeat(32 * 1024) }, 1009],
  ])('lose their place for %s', async (_, message, reason) => {
    const anna = await join('anna');
    const guest = await join('mallory');
    await seesOnly(anna, guest);
    guest.say(message);
    expect(await guest.gone()).toBe(reason);
    await seesOnly(anna);
    expect(anna.heard('news')).toEqual([]);
  });

  it('lose their place for bytes instead of text', async () => {
    const guest = await join('mallory');
    guest.socket.send(Buffer.from('{"kind":"ping"}'));
    expect(await guest.gone()).toBe(1008);
  });

  it('lose their place for broken frames', async () => {
    const [anna, guest] = [await join('anna'), await join('mallory')];
    (guest.socket as unknown as { _socket: NodeJS.WritableStream })._socket.write(Buffer.from('ffffffffffffffff', 'hex'));
    await guest.gone();
    await seesOnly(anna);
  });

  it('can name a secret like a part of the language', async () => {
    const [anna, guest] = [await join('anna'), await join('mallory')];
    guest.say(`{"kind":"tell","shared":{"__proto__":{"a":1}},"secrets":{"__proto__":"x","constructor":"y","${anna.me}":null}}`);
    expect((await anna.next('news')).secret).toBeNull();
    await join('ben');
  });
});

describe('the door', () => {
  const answerTo = (guest: Guest) =>
    new Promise<number | undefined>((resolve) => {
      guest.socket.on('unexpected-response', (_, response) => resolve(response.statusCode));
      guest.socket.on('open', () => resolve(101));
    });

  it('is open to the own page only', async () => {
    expect(await answerTo(new Guest({ origin: `http://${address()}` }))).toBe(101);
    expect(await answerTo(new Guest({ origin: 'https://cards.example', headers: { host: 'Cards.example' } }))).toBe(101);
    expect(await answerTo(new Guest({ origin: 'https://cards.example', headers: { 'x-forwarded-host': 'cards.example' } }))).toBe(101);
    for (const origin of ['http://evil.example', 'null', 'http://undefined', 'http://127.0.0.1:1', 'nonsense']) expect(await answerTo(new Guest({ origin }))).toBe(403);
  });

  it('is under every folder, and nowhere else', async () => {
    expect(await answerTo(new Guest({}, '/games/poker/online?x=1'))).toBe(101);
    expect(await answerTo(new Guest({}, '/online/else'))).toBe(404);
    expect(await answerTo(new Guest({}, '/offline?/online'))).toBe(404);
  });

  it('leaves other connections to the server they belong to', async () => {
    const live = new WebSocketServer({ noServer: true });
    server.on('upgrade', (request, socket, head) => {
      if (request.url === '/live') live.handleUpgrade(request, socket, head, (other) => other.send('reload'));
    });
    const page = new Guest({}, '/live');
    await vi.waitFor(() => expect(page.texts).toEqual(['reload']));
    await join('anna');
  });

  it('tells a page that asks', async () => {
    const answer = await fetch(`http://${address()}/any/online?now`);
    expect([answer.status, await answer.json()]).toEqual([200, { relay: 1 }]);
    expect((await fetch(`http://${address()}/online.js`)).status).toBe(404);
    expect((await fetch(`http://${address()}/online`, { method: 'POST' })).status).toBe(404);
  });

  it('says where other devices find it, but only to the computer it runs on', async () => {
    vi.spyOn(os, 'networkInterfaces').mockReturnValue({ en0: [{ address: '192.168.1.5', family: 'IPv4', internal: false } as os.NetworkInterfaceInfo] });
    const ask = async (host: string) => {
      const request = get({ port: (server.address() as AddressInfo).port, path: '/online', headers: { host } });
      const [response] = (await once(request, 'response')) as [IncomingMessage];
      return JSON.parse((await response.toArray()).join('')) as unknown;
    };
    expect(await ask('localhost:4173')).toEqual({ relay: 1 });
    server.close();
    server.closeAllConnections();
    server.listen(0, '0.0.0.0');
    await once(server, 'listening');
    expect(await ask('localhost:4173')).toEqual({ relay: 1, host: '192.168.1.5' });
    expect(await ask('192.168.1.5:4173')).toEqual({ relay: 1 });
    expect(await ask('poker.example.org')).toEqual({ relay: 1 });
  });

  it('closes with everybody inside', async () => {
    const anna = await join('anna');
    relay.close();
    expect(await anna.gone()).toBe(1006);
    expect(server.listenerCount('upgrade')).toBe(0);
  });
});
