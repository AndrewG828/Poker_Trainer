/** Puts a service worker beside the finished build that knows all files of it. */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';

/** Pictures are for home screens and shared links. Nobody misses them without a connection. */
const isNeeded = (file: string): boolean => !/\.(png|jpg|webmanifest)$/.test(file);

export function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    writeBundle({ dir }) {
      if (!dir) return;
      const files = readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(dir, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
        .filter((file) => isNeeded(file) && file !== 'sw.js')
        .sort();
      const source = readFileSync(new URL('./serviceWorker.js', import.meta.url), 'utf8');
      const page = readFileSync(join(dir, 'index.html'));
      const version = createHash('sha256').update(files.join()).update(page).update(source).digest('hex').slice(0, 12);
      const names = files.map((file) => (file === 'index.html' ? './' : file));
      writeFileSync(join(dir, 'sw.js'), source.replace('__FILES__', JSON.stringify(names)).replace('__VERSION__', JSON.stringify(version)));
    },
  };
}
