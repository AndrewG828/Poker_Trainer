// @vitest-environment jsdom
import { once } from 'node:events';
import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket as Client } from 'ws';
import { KEY_IN_USE, type Lines, type Link, type News } from './link';
import { attachRelay, type Relay, type RelayOptions } from './relay';
import { findLines, relayLines, type Patience } from './relayLines';

const QUICK: Partial<Patience> = { relay: 100, attempt: 500, firstPause: 15, longestPause: 60, hiccup: 80, beat: 40, answer: 60, breath: 5 };

/** What the browser has open. The real one names the page to the server by itself. */
const sockets: BrowserSocket[] = [];
class BrowserSocket extends Client {
  constructor(url: string) {
    super(url, { origin: location.origin });
    this.on('error', () => {});
    sockets.push(this);
  }
}

declare const jsdom: { reconfigure(settings: { url: string }): void };

let server: Server;
let relay: Relay | null;
let port = 0;
const visitors = new Set<Socket>();
const links: Link[] = [];

async function open(answer?: RequestListener) {
  server = createServer(answer ?? ((request, response) => relay?.answer(request, response, () => response.writeHead(404).end())));
  server.on('connection', (socket) => {
    visitors.add(socket);
    socket.on('close', () => visitors.delete(socket));
  });
  relay = answer ? null : attachRelay(server, { answerMs: 50 });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  port = (server.address() as AddressInfo).port;
  jsdom.reconfigure({ url: `http://127.0.0.1:${port}/games/?theme=dark#play` });
}

async function shut() {
  if (!server.listening) return;
  server.close();
  for (const socket of visitors) socket.destroy();
  await once(server, 'close');
}

const lines = (patience: Partial<Patience> = {}): Lines => relayLines(new URL('./online', location.href), { ...QUICK, ...patience });

async function join(key: string, from = lines()) {
  const link = await from.connect('KQ7', key);
  links.push(link);
  return link;
}

/** The app once more, in another tab. */
async function otherPage(): Promise<Lines> {
  vi.resetModules();
  return (await import('./relayLines')).relayLines(new URL('./online', location.href), QUICK);
}

function listen(link: Link) {
  const news: News[] = [];
  return { news, stop: link.hear((item) => news.push(item)), last: () => news.at(-1) };
}

const names = (...of: Link[]) => of.map(({ me }) => me).sort();

/** Two at a table who have seen each other. */
async function pair(patience: Partial<Patience> = {}) {
  const [anna, ben] = [await join('anna', lines(patience)), await join('ben')];
  await soon(() => expect(anna.present.get()).toEqual(names(anna, ben)));
  return [anna, ben];
}

function follow<T>(store: { get(): T; subscribe(listener: () => void): () => void }) {
  const values: T[] = [];
  store.subscribe(() => values.push(store.get()));
  return values;
}

const soon = (check: () => void) => vi.waitFor(check, { interval: 2 });
const rest = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const look = (state: DocumentVisibilityState) => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(async () => {
  vi.stubGlobal('WebSocket', BrowserSocket);
  await open();
});

afterEach(async () => {
  links.splice(0).forEach((link) => link.leave());
  sockets.splice(0).forEach((socket) => socket.terminate());
  await shut();
  port = 0;
  delete window.tableLines;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('findLines', () => {
  it('finds the relay beside the page', async () => {
    const found = await findLines(QUICK);
    const [anna, ben] = [await join('anna', found!), await join('ben', found!)];
    await soon(() => expect(anna.present.get()).toEqual(names(anna, ben)));
  });

  it.each<[string, RequestListener]>([
    ['answers that there is nothing', (_, response) => response.writeHead(404).end('not found')],
    ['shows the page for every address', (_, response) => response.setHeader('Content-Type', 'text/html').end('<!doctype html><title>Poker</title>')],
    ['has some other JSON there', (_, response) => response.end('{"status":"online"}')],
    ['has an empty JSON there', (_, response) => response.end('null')],
  ])('finds none where the host %s', async (_, answer) => {
    await shut();
    await open(answer);
    expect(await findLines(QUICK)).toBeNull();
  });

  it.each<[string, RequestListener]>([
    ['never answers', () => {}],
    ['stops in the middle', (_, response) => response.write('{"relay"')],
  ])('does not know where the host %s', async (_, answer) => {
    await shut();
    await open(answer);
    await expect(findLines(QUICK)).rejects.toThrow();
  });

  it('does not know without a connection', async () => {
    await shut();
    await expect(findLines(QUICK)).rejects.toThrow();
  });

  it('takes the lines the page around it brings', async () => {
    const own = { invitation: () => null, connect: () => Promise.reject(new Error('closed')) };
    window.tableLines = Promise.resolve(own);
    expect(await findLines()).toBe(own);
    window.tableLines = Promise.resolve(null);
    expect(await findLines()).toBeNull();
    window.tableLines = Promise.reject(new Error('broken'));
    expect(await findLines()).toBeNull();
  });

  it('invites to an address that works on other devices too', async () => {
    await shut();
    await open((_, response) => response.end('{"relay":1,"host":"192.168.1.5"}'));
    const found = await findLines(QUICK);
    expect(found!.invitation('KQ7')).toBe(`http://192.168.1.5:${port}/games/?theme=dark#friends/KQ7`);
  });

  it('invites to the page itself', () => {
    expect(lines().invitation('KQ7')).toBe(`http://127.0.0.1:${port}/games/?theme=dark#friends/KQ7`);
  });
});

describe('connect', () => {
  it('is through when everything is there: who is present, and what they told', async () => {
    const anna = await join('anna');
    anna.tell({ hand: 1 });
    await soon(() => expect(sockets[0].bufferedAmount).toBe(0));
    const ben = await join('ben');
    expect(ben.isUp.get()).toBe(true);
    expect(ben.present.get()).toEqual(names(anna, ben));
    expect(listen(ben).news).toEqual([{ from: anna.me, shared: { hand: 1 }, secret: undefined }]);
  });

  it('fails when there is no way', async () => {
    await shut();
    await expect(join('anna')).rejects.toThrow('There is no way to the table.');
    await rest(40);
    expect(sockets).toHaveLength(1);
  });

  it('fails when nobody answers', async () => {
    await shut();
    await open(() => {});
    server.on('upgrade', () => {});
    await expect(join('anna', lines({ attempt: 50 }))).rejects.toThrow('There is no way to the table.');
  });

  it('fails with a reason of its own when another page is there with the same key', async () => {
    await join('anna');
    await expect(join('anna', await otherPage())).rejects.toThrow(KEY_IN_USE);
  });
});

describe('telling and hearing', () => {
  it('brings each their own secret', async () => {
    const [anna, ben, cleo] = [await join('anna'), await join('ben'), await join('cleo')];
    const [toBen, toCleo] = [listen(ben), listen(cleo)];
    anna.tell('flop', { [ben.me]: 'aces' });
    await soon(() => expect(toBen.last()).toEqual({ from: anna.me, shared: 'flop', secret: 'aces' }));
    await soon(() => expect(toCleo.last()).toEqual({ from: anna.me, shared: 'flop', secret: undefined }));
  });

  it('says only the last of what is told in one go', async () => {
    const [anna, ben] = await pair();
    const { news } = listen(ben);
    const send = vi.spyOn(sockets[0], 'send');
    for (let n = 1; n <= 5; n++) anna.tell(n);
    await soon(() => expect(news.map(({ shared }) => shared)).toEqual([5]));
    expect(send).toHaveBeenCalledOnce();
  });

  it('may be quicker than the relay allows', async () => {
    const [anna, ben] = await pair({ breath: 50 });
    const heard = listen(ben);
    for (let n = 0; n <= 300; n++) {
      anna.tell(n);
      await rest(0);
    }
    await soon(() => expect(heard.last()?.shared).toBe(300));
    expect(heard.news.length).toBeGreaterThan(2);
    expect(sockets).toHaveLength(2);
  });

  it('begins with the latest of everybody, however late somebody listens', async () => {
    const [anna, ben] = await pair();
    const first = listen(ben);
    anna.tell('one', { [ben.me]: 'my one' });
    await soon(() => expect(first.last()?.shared).toBe('one'));
    anna.tell('two', { [ben.me]: 'my two' });
    await soon(() => expect(first.last()?.shared).toBe('two'));
    expect(listen(ben).news).toEqual([{ from: anna.me, shared: 'two', secret: 'my two' }]);
  });

  it('stops when asked to', async () => {
    const [anna, ben] = await pair();
    const [one, two] = [listen(ben), listen(ben)];
    one.stop();
    anna.tell('x');
    await soon(() => expect(two.news).toHaveLength(1));
    expect(one.news).toEqual([]);
  });

  it('goes on when a listener stumbles over what it hears', async () => {
    const complain = vi.spyOn(console, 'error').mockImplementation(() => {});
    const [anna, ben] = await pair();
    ben.hear(() => {
      throw new Error('nonsense');
    });
    const { news } = listen(ben);
    anna.tell('x');
    await soon(() => expect(news).toHaveLength(1));
    expect(complain).toHaveBeenCalledOnce();
  });

  it('says at once when it is too much, and stays connected', async () => {
    const [anna, ben] = await pair();
    const heard = listen(ben);
    expect(() => anna.tell('ä'.repeat(17_000))).toThrow(RangeError);
    anna.tell('ä'.repeat(16_000));
    await soon(() => expect(heard.news).toHaveLength(1));
    expect(sockets).toHaveLength(2);
  });
});

describe('a lost connection', () => {
  it('that comes back soon is nobody’s business', async () => {
    const [anna, ben] = await pair({ hiccup: 1000 });
    const changes = [follow(anna.isUp), follow(anna.present)];
    const heard = listen(anna);
    sockets[0].terminate();
    ben.tell('meanwhile', { [anna.me]: 'psst' });
    await soon(() => expect(heard.last()).toEqual({ from: ben.me, shared: 'meanwhile', secret: 'psst' }));
    expect(sockets).toHaveLength(3);
    expect(changes).toEqual([[], []]);
  });

  it('for longer is told, and everything is as before when the relay is there again', async () => {
    const [anna, ben] = await pair();
    const heard = [listen(anna), listen(ben)];
    const seen: unknown[] = [];
    anna.isUp.subscribe(() => seen.push(['up', anna.isUp.get()]));
    anna.present.subscribe(() => seen.push(anna.present.get()));
    ben.tell('told before', { [anna.me]: 'for anna' });
    await soon(() => expect(heard[0].news).toHaveLength(1));
    await shut();
    await soon(() => expect(ben.isUp.get() || anna.isUp.get()).toBe(false));
    expect(seen).toEqual([['up', false], [anna.me]]);
    anna.tell('told while down', { [ben.me]: 'for ben' });
    await rest(100);
    await open();
    await soon(() => expect(heard[1].last()).toEqual({ from: anna.me, shared: 'told while down', secret: 'for ben' }));
    await soon(() => expect(heard[0].news.slice(1)).toEqual([{ from: ben.me, shared: 'told before', secret: 'for anna' }]));
    await soon(() => expect(anna.present.get()).toEqual(names(anna, ben)));
    expect([anna.isUp.get(), ben.isUp.get()]).toEqual([true, true]);
  });

  it('is tried again after growing pauses', async () => {
    await join('anna', lines({ firstPause: 20, longestPause: 80 }));
    await shut();
    const { length } = sockets;
    await rest(330);
    expect(sockets.length - length).toBeGreaterThanOrEqual(3);
    expect(sockets.length - length).toBeLessThanOrEqual(6);
  });

  it('is noticed when nothing arrives any more', async () => {
    const [anna, ben] = await pair();
    const heard = listen(anna);
    sockets[0].pause();
    ben.tell('are you there?');
    await soon(() => expect(heard.last()?.shared).toBe('are you there?'));
    expect(sockets).toHaveLength(3);
    expect(anna.isUp.get()).toBe(true);
  });

  it('is replaced as soon as somebody looks after a long sleep', async () => {
    const slow = { ...QUICK, beat: 60_000, answer: 60_000, firstPause: 60_000 };
    const [anna, ben] = await pair(slow);
    const heard = listen(anna);
    sockets[0].pause();
    look('hidden');
    ben.tell('your turn');
    await rest(30);
    expect(sockets).toHaveLength(2);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 130_000);
    look('visible');
    await soon(() => expect(heard.last()?.shared).toBe('your turn'));
    expect(anna.isUp.get()).toBe(true);
  });

  it('is only asked after a short look away', async () => {
    await join('anna', lines({ beat: 60_000, answer: 60_000 }));
    const send = vi.spyOn(sockets[0], 'send');
    look('hidden');
    look('visible');
    expect(send.mock.calls).toEqual([['{"kind":"ping"}']]);
    await rest(20);
    expect(sockets).toHaveLength(1);
  });

  it.each(['the network is back', 'somebody looks'])('does not wait for the next try when %s', async (event) => {
    const anna = await join('anna', lines({ firstPause: 60_000, longestPause: 60_000, hiccup: 10 }));
    await shut();
    await soon(() => expect(anna.isUp.get()).toBe(false));
    await open();
    if (event === 'somebody looks') look('visible');
    else window.dispatchEvent(new Event('online'));
    await soon(() => expect(anna.isUp.get()).toBe(true));
  });

  it('is not tried twice when both happen together', async () => {
    const anna = await join('anna', lines({ firstPause: 1000, hiccup: 10 }));
    await shut();
    await soon(() => expect(anna.isUp.get()).toBe(false));
    await open();
    const { length } = sockets;
    look('visible');
    window.dispatchEvent(new Event('online'));
    await soon(() => expect(anna.isUp.get()).toBe(true));
    expect(sockets).toHaveLength(length + 1);
  });

  it('comes back by itself after another page had the key for a while', async () => {
    const anna = await join('anna', lines({ beat: 60_000, longestPause: 20 }));
    sockets[0].pause();
    const second = await join('anna', await otherPage());
    sockets[0].resume();
    await soon(() => expect(anna.isUp.get()).toBe(false));
    await rest(80);
    expect([anna.isUp.get(), second.isUp.get()]).toEqual([false, true]);
    second.leave();
    await soon(() => expect(anna.isUp.get()).toBe(true));
  });
});

/** The same address, and a relay with other rules. */
function refit(options: RelayOptions) {
  relay?.close();
  relay = attachRelay(server, { answerMs: 50, beatMs: 20, ...options });
}

describe('a connection that the host will cut', () => {
  it('is renewed before that, and nobody notices', async () => {
    refit({ lifeMs: 100 });
    const [anna, ben] = await pair({ hiccup: 0 });
    const changes = [follow(anna.isUp), follow(anna.present), follow(ben.present)];
    const heard = [listen(anna), listen(ben)];
    for (let n = 1; n <= 40; n++) {
      anna.tell(`anna ${n}`);
      ben.tell(`ben ${n}`, { [anna.me]: n });
      await rest(10);
    }
    await soon(() => expect(heard.map((one) => one.last()?.shared)).toEqual(['ben 40', 'anna 40']));
    expect(sockets.length).toBeGreaterThanOrEqual(6);
    expect(changes).toEqual([[], [], []]);
    await soon(() => expect(sockets.filter(({ readyState }) => readyState === Client.OPEN)).toHaveLength(2));
  });

  it('works on when the new one does not come through, and is renewed later', async () => {
    const [anna, ben] = await pair({ hiccup: 0, attempt: 60 });
    const ups = follow(anna.isUp);
    const heard = listen(anna);
    const upgrade = server.listeners('upgrade')[0] as (...of: unknown[]) => void;
    server.off('upgrade', upgrade);
    server.on('upgrade', () => {});
    sockets[0].emit('message', '{"kind":"renew"}');
    await rest(100);
    ben.tell('meanwhile');
    await soon(() => expect(heard.last()?.shared).toBe('meanwhile'));
    server.removeAllListeners('upgrade').on('upgrade', upgrade);
    await soon(() => expect(sockets[0].readyState).toBe(Client.CLOSED));
    ben.tell('and then');
    await soon(() => expect(heard.last()?.shared).toBe('and then'));
    expect(ups).toEqual([]);
  });

  it('can be cut while the new one is on its way', async () => {
    const [anna, ben] = await pair({ hiccup: 1000 });
    const ups = follow(anna.isUp);
    const heard = listen(ben);
    sockets[0].emit('message', '{"kind":"renew"}');
    sockets[0].terminate();
    anna.tell('still here');
    await soon(() => expect(heard.last()?.shared).toBe('still here'));
    expect([ups, sockets.length]).toEqual([[], 3]);
  });

  it('comes back when the new one is given up just after it has taken the place', async () => {
    const [anna, ben] = await pair({ hiccup: 1000, attempt: 60, firstPause: 10, longestPause: 5000, beat: 5000, answer: 5000 });
    const heard = listen(ben);
    sockets[0].emit('message', '{"kind":"renew"}');
    sockets[2].onmessage = () => {};
    const { onclose } = sockets[0];
    sockets[0].onclose = (event) => setTimeout(() => onclose?.call(sockets[0], event), 120);
    await rest(200);
    anna.tell('back again');
    await soon(() => expect(heard.last()?.shared).toBe('back again'));
    await soon(() => expect(anna.present.get()).toEqual(names(anna, ben)));
  });

  it('can lead to a relay that is behind, and nothing older is heard after something newer', async () => {
    const [anna, ben] = await pair();
    const heard = listen(anna);
    ben.tell('the turn');
    await soon(() => expect(heard.last()?.shared).toBe('the turn'));
    const late = { kind: 'news', from: ben.me, shared: 'the flop', at: Date.now() - 1000 };
    sockets[0].emit('message', JSON.stringify(late));
    expect(heard.last()?.shared).toBe('the turn');
    sockets[0].emit('message', JSON.stringify({ ...late, shared: 'the river', at: Date.now() + 1000 }));
    expect(heard.last()?.shared).toBe('the river');
  });

  it('takes both along when the player leaves in between', async () => {
    const [anna, ben] = await pair();
    sockets[0].emit('message', '{"kind":"renew"}');
    anna.leave();
    await soon(() => expect(ben.present.get()).toEqual([ben.me]));
    await rest(80);
    expect([ben.present.get(), sockets.length]).toEqual([[ben.me], 3]);
  });
});

describe('a table that was quiet for long', () => {
  it('sleeps until the player does something', async () => {
    refit({ quietMs: 150 });
    const [anna, ben] = await pair({ hiccup: 1000 });
    anna.tell('your turn');
    const heard = listen(ben);
    await soon(() => expect([anna.isAsleep.get(), anna.isUp.get(), anna.present.get()]).toEqual([true, false, [anna.me]]));
    await rest(100);
    expect(sockets).toHaveLength(2);
    window.dispatchEvent(new Event('pointerdown'));
    await soon(() => expect([anna.isAsleep.get(), anna.isUp.get()]).toEqual([false, true]));
    look('visible');
    await soon(() => expect(ben.isUp.get()).toBe(true));
    await soon(() => expect(anna.present.get()).toEqual(names(anna, ben)));
    expect(heard.last()?.shared).toBe('your turn');
    window.dispatchEvent(new Event('pointerdown'));
    await rest(40);
    expect(sockets).toHaveLength(4);
  });

  it('can be left while it sleeps', async () => {
    refit({ quietMs: 50 });
    const anna = await join('anna');
    await soon(() => expect(anna.isAsleep.get()).toBe(true));
    anna.leave();
    window.dispatchEvent(new Event('keydown'));
    await rest(40);
    expect([sockets.length, anna.isAsleep.get()]).toEqual([1, false]);
  });
});

describe('leave', () => {
  it('is seen at once, brings the last word, and is final', async () => {
    const [anna, ben] = await pair();
    const heard = listen(ben);
    const own = listen(anna);
    anna.tell('goodbye');
    anna.leave();
    await soon(() => expect(ben.present.get()).toEqual([ben.me]));
    expect(heard.last()?.shared).toBe('goodbye');
    anna.tell('one more thing');
    ben.tell('are you there?');
    await rest(60);
    expect(sockets).toHaveLength(2);
    ben.leave();
    window.dispatchEvent(new Event('online'));
    look('visible');
    expect(sockets).toHaveLength(2);
    expect(heard.news).toHaveLength(1);
    expect(own.news).toEqual([]);
    expect([anna.isUp.get(), anna.present.get()]).toEqual([false, [anna.me]]);
  });

  it('can wait until the last word is out, even right after a loss that nobody has heard of yet', async () => {
    const [anna, ben] = await pair({ hiccup: 2000 });
    const heard = listen(ben);
    anna.tell('hello');
    expect(anna.isTold.get()).toBe(false);
    await soon(() => expect(anna.isTold.get()).toBe(true));
    await shut();
    await soon(() => expect(ben.isUp.get()).toBe(false));
    anna.tell('goodbye');
    await rest(20);
    expect([anna.isUp.get(), anna.isTold.get()]).toEqual([true, false]);
    await open();
    await soon(() => expect(anna.isTold.get()).toBe(true));
    anna.leave();
    await soon(() => expect(heard.last()?.shared).toBe('goodbye'));
  });

  it('works while the connection is down', async () => {
    const anna = await join('anna');
    await shut();
    await soon(() => expect(anna.isUp.get()).toBe(false));
    anna.leave();
    const { length } = sockets;
    await rest(80);
    expect(sockets).toHaveLength(length);
  });

  it('is what happens to a connection when the same page opens another one', async () => {
    const ben = await join('ben');
    const first = await join('anna');
    const second = await join('anna');
    await soon(() => expect(first.isUp.get()).toBe(false));
    await rest(60);
    expect(sockets).toHaveLength(3);
    first.leave();
    second.tell('still here');
    const heard = listen(ben);
    await soon(() => expect(heard.last()?.shared).toBe('still here'));
    expect(ben.present.get()).toEqual(names(ben, second));
  });
});
