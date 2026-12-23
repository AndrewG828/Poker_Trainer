import { assert, constantFrom, integer, property } from 'fast-check';
import { describe, expect, it } from 'vitest';
import { classCells, classFromName } from '@/poker/cards';
import { INK_DARK, INK_LIGHT } from '@/ui/kit/color';
import { cellAt, cellGap, cellSize, cellStart, paintHand, paintRange, SIDE, zoomedSize } from './rangePaint';

const width = integer({ min: 288, max: 1500 });
const ratio = constantFrom(1, 2, 3);

describe('the grid', () => {
  it('fills the canvas exactly, with cells that differ by one pixel at most', async () => {
    await assert(
      property(width, ratio, (side, dpr) => {
        const gap = cellGap(dpr);
        const sizes = Array.from({ length: SIDE }, (_, i) => cellSize(i, side, gap));
        expect(cellStart(0, side, gap)).toBe(0);
        expect(cellStart(SIDE - 1, side, gap) + sizes[SIDE - 1]).toBe(side);
        expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
        for (const size of sizes) expect(Number.isInteger(size)).toBe(true);
      }),
    );
  });

  it('finds the cell under the finger', () => {
    const middle = (name: string) => {
      const { row, col } = classCells[classFromName(name)];
      return cellAt((col + 0.5) / SIDE, (row + 0.5) / SIDE);
    };
    for (const name of ['AA', 'AKs', 'AKo', 'T9s', '72o', '22']) expect(classCells[middle(name)].name).toBe(name);
  });

  it('holds on to the edge when the finger leaves the grid', () => {
    expect(classCells[cellAt(-3, -0.2)].name).toBe('AA');
    expect(classCells[cellAt(1, 1)].name).toBe('22');
    expect(classCells[cellAt(4, -1)].name).toBe('A2s');
  });

  it('enlarges a cell by an even number of pixels, so that it stays sharp around the same middle', () => {
    for (let cell = 20; cell < 130; cell++) expect((zoomedSize(cell) - cell) % 2).toBe(0);
  });
});

interface Written {
  readonly text: string;
  readonly ink: string;
  readonly px: number;
  readonly from: number;
  readonly to: number;
  readonly y: number;
}

/** Just enough of a canvas to add up the painted areas and to read the labels. A letter is 0.7 of its size wide. */
function fakeCanvas(side: number) {
  const areas = new Map<string, number>();
  const outside: string[] = [];
  const written: Written[] = [];
  const rims: string[] = [];
  const g = {
    canvas: { width: side, height: side },
    fillStyle: '',
    font: '',
    clearRect: () => {},
    beginPath: () => {},
    roundRect: () => {},
    fill: () => {},
    size() {
      return Number(/([\d.]+)px/.exec(this.font)?.[1] ?? 0);
    },
    strokeText: (text: string) => void rims.push(text),
    fillText(text: string, x: number, y: number) {
      written.push({ text, ink: this.fillStyle, px: this.size(), from: x, to: x + this.measureText(text).width, y });
    },
    measureText(text: string) {
      return { width: text.length * 0.7 * this.size() };
    },
    fillRect(x: number, y: number, w: number, h: number) {
      if (x < 0 || y < 0 || x + w > side + 1e-6 || y + h > side + 1e-6 || w < 0 || h < 0) outside.push(`${x} ${y} ${w} ${h}`);
      areas.set(this.fillStyle, (areas.get(this.fillStyle) ?? 0) + w * h);
    },
  };
  return { g: g as unknown as CanvasRenderingContext2D, areas, outside, written, rims };
}

describe('painting', () => {
  const hands = (value: number): number[] => classCells.map(() => value);

  it('gives every action an area in proportion to reach times frequency', async () => {
    const percent = integer({ min: 1, max: 100 });
    await assert(
      property(percent, percent, (reach, raise) => {
        const { g, areas, outside } = fakeCanvas(100);
        paintHand(g, 100, 0, { ratio: 1, reach: hands(reach / 100), freq: [hands(raise / 100), hands(1 - raise / 100)], colors: ['#FF8C42', '#3D6EE6'], font: 'x' });
        expect(areas.get('#FF8C42')).toBeCloseTo(reach * raise, 6);
        expect(areas.get('#3D6EE6') ?? 0).toBeCloseTo(reach * (100 - raise), 6);
        expect(outside).toEqual([]);
      }),
    );
  });

  it('paints the whole grid inside the canvas', () => {
    const { g, areas, outside } = fakeCanvas(1074);
    paintRange(g, 1074, { ratio: 3, reach: hands(1), freq: [hands(0.25), hands(0.75)], colors: ['#FF8C42', '#3D6EE6'], font: 'x' });
    const cells = (1074 - 12 * cellGap(3)) ** 2;
    expect(outside).toEqual([]);
    expect(areas.get('#FF8C42')).toBeCloseTo(cells * 0.25, 3);
    expect(areas.get('#3D6EE6')).toBeCloseTo(cells * 0.75, 3);
  });

  it('leaves hands that never get here empty', () => {
    const { g, areas } = fakeCanvas(716);
    paintRange(g, 716, { ratio: 2, reach: hands(0), freq: [hands(1)], colors: ['#DF3137'], font: 'x' });
    expect(areas.has('#DF3137')).toBe(false);
  });
});

describe('labels', () => {
  const colors = ['#DF3137', '#3CCB9F', '#294077']; // raise, call, muted fold
  const hands = (value: number): number[] => classCells.map(() => value);
  /** The label of a grid in which every hand has the same mix. */
  const label = (mix: readonly number[], reach = 1) => {
    const canvas = fakeCanvas(716);
    paintRange(canvas.g, 716, { ratio: 2, reach: hands(reach), freq: mix.map(hands), colors, font: 'x' });
    const inks = new Set(canvas.written.map((w) => w.ink));
    return { inks: [...inks], rim: canvas.rims.length > 0, written: canvas.written };
  };

  it('are written once and in one ink, whatever colours meet under them', () => {
    for (const mix of [[1, 0, 0], [0, 1, 0], [0.4, 0.6, 0], [0, 0.8, 0.2], [0.3, 0.3, 0.4]]) {
      const { written } = label(mix);
      const heads = written.filter((w) => w.text.length === 2);
      expect(heads).toHaveLength(169);
      for (const tail of written.filter((w) => w.text.length === 1)) {
        expect(heads.find((w) => w.y === tail.y && Math.abs(w.to - tail.from) < 0.5)?.ink).toBe(tail.ink);
      }
    }
  });

  it('are white on red and blue, near-black on green, and rimmed where neither reads', () => {
    expect(label([1, 0, 0])).toMatchObject({ inks: [INK_LIGHT], rim: false });
    expect(label([0.5, 0, 0.5])).toMatchObject({ inks: [INK_LIGHT], rim: false });
    expect(label([0, 1, 0])).toMatchObject({ inks: [INK_DARK], rim: false });
    expect(label([0.5, 0.5, 0])).toMatchObject({ inks: [INK_LIGHT], rim: true });
    expect(label([0, 0.5, 0.5])).toMatchObject({ inks: [INK_LIGHT], rim: true });
  });

  it('ignore a colour that only touches their edge', () => {
    expect(label([0, 0.95, 0.05])).toMatchObject({ inks: [INK_DARK], rim: false });
  });

  it('are never smaller than 11px and never wider than their cell', async () => {
    await assert(
      property(integer({ min: 288, max: 900 }), ratio, (css, dpr) => {
        const side = css * dpr;
        const { g, written } = fakeCanvas(side);
        paintRange(g, side, { ratio: dpr, reach: hands(1), freq: [hands(1)], colors: [colors[2]], font: 'x' });
        const cell = cellSize(0, side, cellGap(dpr));
        for (const { px } of written) expect(px).toBeGreaterThanOrEqual(11 * dpr - 0.05);
        const suited = written.filter((w) => w.text === 's');
        for (const s of suited) {
          const head = written.find((w) => w.y === s.y && Math.abs(w.to - s.from) < 0.5);
          expect(head && s.to - head.from).toBeLessThanOrEqual(cell);
        }
        expect([0, 78]).toContain(suited.length);
      }),
    );
  });

  it('name the enlarged hand in full on the narrowest phone', () => {
    const cell = cellSize(0, 576, cellGap(2));
    const { g, written } = fakeCanvas(zoomedSize(cell));
    paintHand(g, zoomedSize(cell), classFromName('AQo'), { ratio: 2, reach: hands(1), freq: [hands(1)], colors: [colors[2]], font: 'x' });
    expect(written.map((w) => w.text).join('')).toBe('AQo');
  });
});
