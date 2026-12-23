/**
 * Brings preflop charts into the web app, or out of it for the engine's tools.
 *
 *   node scripts/charts.mjs pack FOLDER
 *   node scripts/charts.mjs unpack FOLDER
 *
 * FOLDER holds charts as `make_chart` writes them, one file per table size and
 * depth, for example `8_100.bin`. The app has them compressed in
 * src/brain/charts.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

const [direction, folder] = process.argv.slice(2);
if (!folder || !['pack', 'unpack'].includes(direction)) throw new Error('Usage: node scripts/charts.mjs pack|unpack FOLDER');
const app = fileURLToPath(new URL('../src/brain/charts', import.meta.url));
const kb = (bytes) => `${(bytes / 1024).toFixed(0)} KB`;

const [from, to, name, convert] =
  direction === 'pack'
    ? [folder, app, /^(\d+)_(\d+)\.bin$/, (bytes) => deflateRawSync(bytes, { level: 9 })]
    : [app, folder, /^(\d+)-(\d+)\.bin$/, (bytes) => inflateRawSync(bytes)];

mkdirSync(to, { recursive: true });
let total = 0;
for (const file of readdirSync(from)) {
  const [, players, depth] = name.exec(file) ?? [];
  if (!players) continue;
  const before = readFileSync(join(from, file));
  const after = convert(before);
  writeFileSync(join(to, `${players}${direction === 'pack' ? '-' : '_'}${depth}.bin`), after);
  total += after.length;
  console.log(`${players} players, ${depth} bb: ${kb(before.length)} to ${kb(after.length)}`);
}
console.log(`${kb(total)} in ${to}`);
