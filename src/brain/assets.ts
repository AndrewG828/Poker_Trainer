/** Fetches the engine and the preflop charts. */
import engineUrl from './engine.wasm?url';
import type { Assets } from './host';
import type { BrainTable } from './types';

/** Enough to play with, and a way to get the charts that can wait. */
export interface Delivery extends Assets {
  readonly rest?: () => Promise<Assets['charts']>;
}

/** Compressed by `scripts/charts.mjs`. "8-60.bin" is for three to eight players with stacks of 60 big blinds. */
const urls = import.meta.glob<string>('./charts/*.bin', { query: '?url', import: 'default', eager: true });
const charts = Object.entries(urls).map(([path, url]) => {
  const [, players, depth] = /(\d+)-(\d+)\.bin$/.exec(path)!;
  return { players: Number(players), depth: Number(depth), url };
});

/** The most common table, in case nobody says which one it will be. */
const USUAL: BrainTable = { players: 6, depth: 100 };

export async function unpack(packed: ArrayBuffer): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function get(url: string, priority: RequestPriority = 'auto'): Promise<ArrayBuffer> {
  const answer = await fetch(url, { priority });
  if (!answer.ok) throw new Error(`Part of the app could not be downloaded (${answer.status}).`);
  return answer.arrayBuffer();
}

/**
 * Gets what the table needs. The other charts are five times as much, and can come while the first hand is played.
 * `onProgress` gets the share that has arrived.
 */
export async function loadAssets(onProgress: (share: number) => void, table = USUAL): Promise<Delivery> {
  const isFar = ({ depth }: { readonly depth: number }): number => Math.abs(Math.log(depth / table.depth));
  // The charts for two players are tiny.
  const small = charts.filter(({ players }) => players === 2);
  const [best, ...others] = charts.filter(({ players }) => players > 2).sort((a, b) => isFar(a) - isFar(b));
  const [now, later] = table.players > 2 ? [[...small, best], others] : [small, [best, ...others]];

  const pieces = [get(engineUrl), Promise.all(now.map(({ url }) => get(url).then(unpack)))] as const;
  let done = 0;
  for (const piece of pieces) piece.then(() => onProgress(++done / (pieces.length + 1)), () => {});
  const [engine, first] = await Promise.all(pieces);
  const module = await WebAssembly.compile(engine);
  onProgress(1);
  return { engine: module, charts: first, rest: () => Promise.all(later.map(({ url }) => get(url, 'low').then(unpack))) };
}
