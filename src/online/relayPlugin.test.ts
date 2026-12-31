import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createServer, preview, type InlineConfig } from 'vite';
import { WebSocket } from 'ws';
import { relay } from './relayPlugin';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'relay-'));
  writeFileSync(join(root, 'index.html'), '<!doctype html><title>Poker</title>');
});

afterEach(() => rmSync(root, { recursive: true }));

const config = (): InlineConfig => ({
  root,
  configFile: false,
  logLevel: 'silent',
  plugins: [relay()],
  build: { outDir: root },
  server: { port: 0, host: '127.0.0.1' },
  preview: { port: 0, host: '127.0.0.1' },
});

it.each([
  ['the finished app', () => preview(config())],
  ['the app in development', async () => (await createServer(config())).listen()],
])('runs beside %s, and stops with it', async (_, start) => {
  const server = await start();
  const page = server.resolvedUrls!.local[0];
  expect(await (await fetch(`${page}online`)).json()).toEqual({ relay: 1 });
  expect(await (await fetch(page)).text()).toContain('<title>Poker</title>');
  const socket = new WebSocket(`${page.replace('http', 'ws')}online`);
  const said: string[] = [];
  socket.on('message', (data) => said.push(String(data)));
  socket.on('open', () => socket.send('{"kind":"join","code":"KQ7","key":"anna","page":"1"}'));
  await vi.waitFor(() => expect(said[0]).toContain('"kind":"joined"'));
  await server.close();
  await vi.waitFor(() => expect(socket.readyState).toBe(socket.CLOSED));
});
