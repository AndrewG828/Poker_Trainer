// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatPercent } from '@/poker/format';
import { tableFormats } from './amounts';
import { Count, type Counting } from './Count';
import { widthOf } from './text';

const BLINDS = tableFormats({ units: 'bb', bb: 200 });
const DOLLARS = tableFormats({ units: 'money', bb: 200 });

let root: Root;
let app: HTMLElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  app = document.createElement('div');
  root = createRoot(app);
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const show = (value: number, format: (value: number) => string, counting: Counting | null, step = 1) => act(() => root.render(<Count value={value} format={format} step={step} counting={counting} />));
/** What can be read, frame by frame. */
function read(ms: number): string[] {
  const texts = [app.textContent ?? ''];
  for (let t = 0; t < ms; t += 16) {
    vi.advanceTimersByTime(16);
    texts.push(app.textContent ?? '');
  }
  return texts;
}
const numberIn = (text: string): number => Number(text.replace(/[$,]/g, ''));

describe('Count', () => {
  it.each([
    ['1.5 to 4 blinds', 300, 800, BLINDS],
    ['4 to 13.5 blinds', 800, 2700, BLINDS],
    ['$3 to $9', 300, 900, DOLLARS],
    ['$4.50 to $1,234', 450, 123_400, DOLLARS],
  ])('goes up and never needs more room than its goal: %s', (_, from, to, { bet: format, step }) => {
    show(to, format, { from, at: 0, ms: 240 }, step);
    const texts = read(280);
    expect(Math.floor(numberIn(texts[0]))).toBe(Math.floor(numberIn(format(from))));
    expect(texts.at(-1)).toBe(format(to));
    expect(new Set(texts).size).toBeGreaterThan(2);
    expect(texts.map(numberIn)).toEqual(texts.map(numberIn).sort((a, b) => a - b));
    for (const text of texts) expect(widthOf(text)).toBeLessThanOrEqual(widthOf(format(to)));
  });

  it.each([
    ['a stack that is all-in', 400, 0, BLINDS.stack, BLINDS.step, '0.0'],
    ['the first bet', 0, 800, BLINDS.bet, BLINDS.step, '4'],
    ['a chance that is gone', 0.35, 0, formatPercent, 0.01, '0%'],
    ['a sure win', 0.62, 1, formatPercent, 0.01, '100%'],
  ])('shows nothing on the way that is less than can be seen: %s', (_, from, to, format, step, end) => {
    show(to, format, { from, at: 0, ms: 400 }, step);
    const texts = read(440);
    expect(texts.at(-1)).toBe(end);
    expect(new Set(texts).size).toBeGreaterThan(3);
    for (const text of texts) expect(text).not.toMatch(/[<>]/);
  });

  it('waits for its turn', () => {
    show(24_000, BLINDS.stack, { from: 19_500, at: 300, ms: 400 });
    expect(new Set(read(280))).toEqual(new Set(['97.5']));
    expect(read(480).at(-1)).toBe('120.0');
  });

  it('is there at once when it is cut short', () => {
    show(800, BLINDS.bet, { from: 300, at: 0, ms: 240 });
    read(60);
    show(800, BLINDS.bet, null);
    expect(new Set(read(300))).toEqual(new Set(['4']));
  });
});
