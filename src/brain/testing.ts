/** The real engine for tests, which run in Node. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { Engine } from './engine';
import type { Assets } from './host';

const HERE = import.meta.dirname;
const CHARTS = join(HERE, 'charts');

let assets: Promise<Assets> | null = null;

export function testAssets(): Promise<Assets> {
  assets ??= WebAssembly.compile(readFileSync(join(HERE, 'engine.wasm'))).then((engine) => ({
    engine,
    charts: readdirSync(CHARTS).map((name) => new Uint8Array(inflateRawSync(readFileSync(join(CHARTS, name))))),
  }));
  return assets;
}

/** With a tenth of the usual work, unless the numbers have to be right. */
export async function testEngine(isReview: boolean, effort = 0.1, mostKept?: number): Promise<Engine> {
  const { engine: module, charts } = await testAssets();
  const engine = await Engine.create(module, isReview, { effort, mostKept });
  for (const chart of charts) engine.addChart(chart);
  return engine;
}

/** A clock that jumps ahead whenever somebody looks at it, so that nobody thinks for long. */
export function hastyClock(stepMs: number, random: () => number): { now: () => number; random: () => number } {
  let time = 0;
  return { now: () => (time += stepMs), random };
}
