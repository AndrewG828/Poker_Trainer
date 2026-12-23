/**
 * Compiles the Rust engine to WebAssembly and puts it where the app loads it
 * from (src/brain/engine.wasm, checked in, so that nobody needs Rust to run or
 * change the web app).
 *
 *   node scripts/build-engine.mjs
 *
 * Needs Rust with the WebAssembly target:
 *   rustup target add wasm32-unknown-unknown
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = 'wasm32-unknown-unknown';

execFileSync('cargo', ['build', '--release', '--lib', '--target', target], { cwd: join(root, 'engine'), stdio: 'inherit' });

const built = readFileSync(join(root, 'engine/target', target, 'release/poker_engine.wasm'));
const slim = withoutCustomSections(built);
if (!WebAssembly.validate(slim)) throw new Error('The stripped file is not valid WebAssembly.');
writeFileSync(join(root, 'src/brain/engine.wasm'), slim);
const kb = (bytes) => `${Math.round(bytes.length / 1024)} KB`;
console.log(`src/brain/engine.wasm: ${kb(slim)}, ${kb(gzipSync(slim, { level: 9 }))} compressed`);

/** Drops names and tool notes, which browsers do not need. */
function withoutCustomSections(wasm) {
  const parts = [wasm.subarray(0, 8)];
  let at = 8;
  while (at < wasm.length) {
    const start = at;
    const id = wasm[at++];
    let size = 0;
    for (let shift = 0; ; shift += 7) {
      const byte = wasm[at++];
      size |= (byte & 0x7f) << shift;
      if (byte < 0x80) break;
    }
    at += size;
    if (id !== 0) parts.push(wasm.subarray(start, at));
  }
  return Buffer.concat(parts);
}
