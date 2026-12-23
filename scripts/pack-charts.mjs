/**
 * Compresses preflop charts for the web app.
 *
 *   node scripts/pack-charts.mjs FOLDER
 *
 * FOLDER holds what `make_chart` wrote, one file per table size and depth, for
 * example `8_100.bin`. The results go to src/brain/charts.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const [folder] = process.argv.slice(2);
if (!folder) throw new Error('Usage: node scripts/pack-charts.mjs FOLDER');
const target = fileURLToPath(new URL('../src/brain/charts', import.meta.url));
mkdirSync(target, { recursive: true });
let total = 0;
for (const name of readdirSync(folder).filter((file) => /^\d+_\d+\.bin$/.test(file))) {
  const raw = readFileSync(join(folder, name));
  const packed = deflateRawSync(raw, { level: 9 });
  writeFileSync(join(target, name.replace('_', '-')), packed);
  total += packed.length;
  console.log(`${name}: ${(raw.length / 1024).toFixed(0)} KB, ${(packed.length / 1024).toFixed(0)} KB compressed`);
}
console.log(`${(total / 1024).toFixed(0)} KB in all`);
