import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import server from '../../api/online';
import settings from '../../vercel.json';

let address: string;

beforeEach(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  address = `127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(() => server.close());

const [{ source, destination }] = settings.rewrites;

it.each([source, destination])('finds the relay at %s, and takes a player there', async (path) => {
  expect(await (await fetch(`http://${address}${path}`)).json()).toMatchObject({ relay: 1 });
  const socket = new WebSocket(`ws://${address}${path}`, { origin: `http://${address}` });
  const said: string[] = [];
  socket.on('message', (data) => said.push(String(data)));
  socket.on('open', () => socket.send('{"kind":"join","code":"KQ7","key":"anna","page":"1"}'));
  await vi.waitFor(() => expect(said[0]).toContain('"kind":"joined"'));
  socket.terminate();
});

it('has nothing else to say', async () => {
  expect((await fetch(`http://${address}/api/other`)).status).toBe(404);
});
