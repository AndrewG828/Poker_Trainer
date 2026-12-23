/** Fetches the engine and the preflop charts. */
import engineUrl from './engine.wasm?url';
import type { Assets } from './host';

/** Compressed by `scripts/pack-charts.mjs`. */
const chartUrls = import.meta.glob<string>('./charts/*.bin', { query: '?url', import: 'default', eager: true });

export async function unpack(packed: ArrayBuffer): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** `onProgress` gets the share of files that have arrived. */
export async function loadAssets(onProgress: (share: number) => void): Promise<Assets> {
  const urls = Object.values(chartUrls);
  let done = 0;
  const get = async (url: string): Promise<ArrayBuffer> => {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`Part of the app could not be downloaded (${answer.status}).`);
    const bytes = await answer.arrayBuffer();
    onProgress(++done / (urls.length + 1));
    return bytes;
  };
  const [engine, ...charts] = await Promise.all([
    get(engineUrl).then((bytes) => WebAssembly.compile(bytes)),
    ...urls.map((url) => get(url).then(unpack)),
  ]);
  return { engine, charts };
}
