import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const css = readFileSync(new URL('review.css', import.meta.url), 'utf8');
/** What the first rule with exactly this selector says. */
const rule = (selector: string): string => css.split('\n').find((line) => line.startsWith(`${selector} {`)) ?? '';

it('lets the win chance of a bet wrap on the card, because a span like "70 to 85%" does not fit beside the folds on every phone', () => {
  const line = '.rv-card .rv-chances[data-kind="bet"]';
  expect(rule(line)).toContain('display: flex; flex-wrap: wrap;');
  expect(rule(`${line} .ch-price-words`)).toContain('flex: 1 0 auto;');
  expect(rule(`${line} .ch-price-track`)).toContain('flex: 1 0 100%;');
});
