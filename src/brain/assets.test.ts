/** What is fetched first, and what can wait. */
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadAssets } from './assets';
import { Engine } from './engine';

const HERE = import.meta.dirname;

/** Answers with the files of this folder and notes their names. */
function serveFiles(): string[] {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    const name = basename(url);
    asked.push(name);
    return new Response(readFileSync(join(HERE, name.endsWith('.bin') ? 'charts' : '', name)));
  });
  return asked;
}

const SMALL = ['2-100.bin', '2-12.bin', '2-20.bin', '2-200.bin', '2-35.bin', '2-60.bin'];

describe('loadAssets', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [{ players: 6, depth: 100 }, '8-100.bin'],
    [{ players: 8, depth: 50 }, '8-60.bin'],
    [{ players: 3, depth: 1000 }, '8-200.bin'],
    [undefined, '8-100.bin'],
  ])('gets the chart for %j first', async (table, chart) => {
    const asked = serveFiles();
    const shares: number[] = [];
    const { charts, rest } = await loadAssets((share) => shares.push(share), table);
    expect(asked.sort()).toEqual([...SMALL, chart, 'engine.wasm'].sort());
    expect(charts).toHaveLength(7);
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
    expect(shares[shares.length - 1]).toBe(1);
    expect(await rest!()).toHaveLength(5);
    expect(new Set(asked).size).toBe(13);
  });

  it('gets no large chart for two players, and everything can be read', async () => {
    const asked = serveFiles();
    const { engine: module, charts, rest } = await loadAssets(() => {}, { players: 2, depth: 100 });
    expect(asked.sort()).toEqual([...SMALL, 'engine.wasm']);
    const engine = await Engine.create(module, 'bots');
    for (const chart of [...charts, ...(await rest!())]) engine.addChart(chart);
    expect(engine.charts()).toHaveLength(12);
  });

  it('says what is wrong when a file is missing', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    await expect(loadAssets(() => {})).rejects.toThrow('could not be downloaded (404)');
  });
});
