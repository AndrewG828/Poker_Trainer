import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const src = fileURLToPath(new URL('..', import.meta.url));
const read = (path: string): string => readFileSync(`${src}/${path}`, 'utf8');
const forced = read('styles/forced-colors.css');
const others = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((path) => path.endsWith('.css') && !path.endsWith('forced-colors.css')).map(read).join('\n');

const classesIn = (css: string): ReadonlySet<string> => new Set(css.match(/\.[a-z]+(?:-+[a-z0-9]+)*/g));
const tokensIn = (css: string): ReadonlySet<string> => new Set(css.match(/--[a-z0-9-]+(?=:)/g));

it('keeps the drawings and the selections of parts that exist, where the system chooses the colours', () => {
  expect(read('main.tsx')).toContain("import './styles/forced-colors.css';");
  const isKnown = classesIn(others);
  expect([...classesIn(forced)].filter((name) => !isKnown.has(name))).toEqual([]);
  const isSet = tokensIn(others);
  expect([...tokensIn(forced)].filter((name) => !isSet.has(name))).toEqual([]);
});
