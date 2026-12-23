/* rangePaint.ts : draws the 13 × 13 grid of starting hands. All lengths are device pixels. */
import { classCells } from '@/poker/cards';
import { contrast, INK_DARK, INK_LIGHT, READABLE } from '@/ui/kit/color';

export const SIDE = 13;

/** Left edge of column i, on whole pixels, so that neighbouring cells differ by one pixel at most. */
export const cellStart = (i: number, side: number, gap: number): number => Math.round((i * (side + gap)) / SIDE);
export const cellSize = (i: number, side: number, gap: number): number => cellStart(i + 1, side, gap) - gap - cellStart(i, side, gap);
export const cellGap = (ratio: number): number => Math.max(1, Math.round(1.5 * ratio));

const ZOOM = 1.45;
/** Side of the enlarged picture of a cell. It differs by an even number, so centred on the cell it stays sharp. */
export const zoomedSize = (cell: number): number => cell + 2 * Math.round((cell * (ZOOM - 1)) / 2);

/** Cell under a point given as a share 0..1 of the grid, limited to the grid. */
export function cellAt(x: number, y: number): number {
  const at = (v: number) => Math.min(SIDE - 1, Math.max(0, Math.floor(v * SIDE)));
  return at(y) * SIDE + at(x);
}

export interface RangePaint {
  /** Device pixels per CSS pixel. */
  readonly ratio: number;
  readonly reach: readonly number[];
  readonly freq: readonly (readonly number[])[];
  readonly colors: readonly string[];
  readonly font: string;
}

/** A cell without colour, as it looks on a panel. Drawn translucent, reckoned with as this. */
const EMPTY = '#26292F';
const EMPTY_FILL = 'rgb(255 255 255 / .065)';
const OUT_OF_RANGE = 'rgb(255 255 255 / .52)';
/** Around a white label on two colours of which one would need a dark label. */
const RIM = 'rgb(16 19 24 / .55)';

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
interface Patch extends Rect {
  readonly color: string;
}

interface Cell extends Rect {
  readonly hand: number;
}

/** The whole grid on a square canvas. */
export function paintRange(g: CanvasRenderingContext2D, side: number, paint: RangePaint): void {
  const gap = cellGap(paint.ratio);
  const cells = classCells.map(({ row, col }, hand): Cell => ({ hand, x: cellStart(col, side, gap), y: cellStart(row, side, gap), w: cellSize(col, side, gap), h: cellSize(row, side, gap) }));
  paintCells(g, cells, 3.5 * paint.ratio, labelSize(cells[0].w / paint.ratio), paint);
}

/** One hand enlarged on a square canvas of its own, with square corners. The label grows less than the cell, so that "AQo" always fits. */
export function paintHand(g: CanvasRenderingContext2D, side: number, hand: number, paint: RangePaint): void {
  paintCells(g, [{ hand, x: 0, y: 0, w: side, h: side }], 0, labelSize(side / ZOOM / paint.ratio) * 1.25, paint);
}

/** CSS px, for a cell of so many. */
const MIN_LABEL = 11;
const labelSize = (cell: number): number => Math.min(16, Math.max(MIN_LABEL, cell * 0.44));

function paintCells(g: CanvasRenderingContext2D, cells: readonly Cell[], radius: number, label: number, paint: RangePaint): void {
  const patches = cells.map((cell) => patchesOf(cell, paint));

  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = EMPTY_FILL;
  for (const { x, y, w, h } of cells) g.fillRect(x, y, w, h);
  for (const { x, y, w, h, color } of patches.flat()) {
    if (color === EMPTY) continue;
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  }

  // One stroke of the eraser rounds all corners. Clipping 169 times would cost more than everything else.
  g.globalCompositeOperation = 'destination-in';
  g.beginPath();
  for (const { x, y, w, h } of cells) g.roundRect(x, y, w, h, radius);
  g.fillStyle = '#000';
  g.fill();
  g.globalCompositeOperation = 'source-over';

  paintLabels(g, cells, patches, label * paint.ratio, paint);
}

/** The coloured areas of one cell, and what stays empty above them. */
function patchesOf({ hand, x, y, w, h }: Cell, { reach, freq, colors, ratio }: RangePaint): Patch[] {
  const fill = reach[hand] > 0 ? Math.max(ratio, Math.round(h * Math.min(1, reach[hand]))) : 0;
  const out: Patch[] = fill < h ? [{ x, y, w, h: h - fill, color: EMPTY }] : [];
  let left = 0;
  for (let a = 0; a < freq.length && fill > 0; a++) {
    const share = freq[a][hand];
    if (!(share > 0.004)) continue;
    const right = Math.min(w, left + w * share);
    out.push({ x: x + left, y: y + h - fill, w: right - left, h: fill, color: colors[a] });
    left = right;
  }
  return out;
}

function paintLabels(g: CanvasRenderingContext2D, cells: readonly Cell[], patches: readonly (readonly Patch[])[], px: number, { reach, ratio, font }: RangePaint): void {
  const small = Math.max(MIN_LABEL * ratio, px * 0.76);
  const inkOn = inkFinder();
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  g.lineWidth = 1.8 * ratio;
  g.strokeStyle = RIM;

  const setFont = (size: number) => {
    g.font = `600 ${size.toFixed(1)}px ${font}`;
    if ('letterSpacing' in g) g.letterSpacing = `${(-0.02 * size).toFixed(2)}px`;
  };
  setFont(small);
  const tail = { s: g.measureText('s').width, o: g.measureText('o').width };
  setFont(px);
  // Where "AQo" does not fit no hand gets its last letter. Then the place says it: suited above the diagonal, offsuit below.
  const suffixes = g.measureText('AQ').width + tail.o <= cells[0].w - 2 * ratio;
  const labels = cells.map((cell, i) => {
    const { name } = classCells[cell.hand];
    const suffix = suffixes ? (name.charAt(2) as 's' | 'o' | '') : '';
    const head = g.measureText(name.slice(0, 2)).width;
    const w = head + (suffix ? tail[suffix] : 0);
    const x = cell.x + (cell.w - w) / 2;
    const y = cell.y + cell.h / 2 + px * 0.36; // half the height of a capital
    // A colour that only grazes the first or last pixel does not count.
    const under = patches[i].filter((p) => p.x < x + w - ratio && p.x + p.w > x + ratio && p.y < y - ratio && p.y + p.h > y - px * 0.72 + ratio);
    const look = reach[cell.hand] > 0 ? inkOn(under.map((p) => p.color)) : { ink: OUT_OF_RANGE, rim: false };
    return { ...look, name: name.slice(0, 2), suffix, x, y, tailX: x + head };
  });

  const draw = (text: string, x: number, y: number, { ink, rim }: Ink) => {
    if (rim) g.strokeText(text, x, y);
    g.fillStyle = ink;
    g.fillText(text, x, y);
  };
  for (const l of labels) draw(l.name, l.x, l.y, l);
  if (!suffixes) return;
  setFont(small);
  for (const l of labels) {
    if (!l.suffix) continue;
    g.globalAlpha = l.ink === OUT_OF_RANGE ? 1 : 0.82;
    draw(l.suffix, l.tailX, l.y, l);
  }
  g.globalAlpha = 1;
}

interface Ink {
  readonly ink: string;
  readonly rim: boolean;
}

/** One ink for the whole label: white or near-black where it can be read on every colour under it, else white with a rim. */
function inkFinder(): (colors: readonly string[]) => Ink {
  const known = new Map<string, { dark: boolean; light: boolean }>();
  const readable = (color: string) => {
    let hit = known.get(color);
    if (!hit) known.set(color, (hit = { dark: contrast(INK_DARK, color) >= READABLE, light: contrast(INK_LIGHT, color) >= READABLE }));
    return hit;
  };
  return (colors) => {
    if (colors.every((c) => readable(c).light)) return { ink: INK_LIGHT, rim: false };
    if (colors.every((c) => readable(c).dark)) return { ink: INK_DARK, rim: false };
    return { ink: INK_LIGHT, rim: true };
  };
}
