import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build, type Rolldown } from 'vite';
import { expect, it } from 'vitest';

const layersIn = (css: string): readonly string[] => [...new Set([...css.matchAll(/@layer ([^;{]+)[;{]/g)].flatMap(([, names]) => names.split(',').map((name) => name.trim())))];

it('puts the style layers of the finished app into the order that tokens.css gives them', async () => {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  const { output } = (await build({ root, logLevel: 'silent', build: { write: false } })) as Rolldown.RolldownOutput;
  const textOf = (name: string): string => {
    const file = output.find(({ fileName }) => fileName === name);
    return file?.type === 'asset' ? String(file.source) : '';
  };
  const sheets = [...textOf('index.html').matchAll(/<link rel="stylesheet"[^>]* href="\.\/([^"]+)"/g)].map(([, name]) => name);
  const wanted = layersIn(readFileSync(new URL('tokens.css', import.meta.url), 'utf8'));
  expect(wanted.length).toBeGreaterThan(1);
  expect(layersIn(sheets.map(textOf).join('\n'))).toEqual(wanted);
});
