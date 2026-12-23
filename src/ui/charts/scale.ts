/* scale.ts : axis ticks, thinning of long series, and line paths. Pure functions. */

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Round axis values that enclose min..max, about `count` of them. Without two finite ends: those of 0..1. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(max - min)) return niceTicks(0, 1, count);
  const size = Math.max(Math.abs(min), Math.abs(max));
  // A line that is flat but for rounding errors would otherwise get ticks that all print the same.
  if (!(max - min > 1e-9 * Math.max(1, size))) {
    const room = Math.max(1, size / 1000);
    return niceTicks(min - room, max + room, count);
  }
  const rough = (max - min) / Math.max(1, count - 1);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough * 0.999) ?? power * 10;
  const first = Math.floor(min / step + 1e-9);
  const last = Math.ceil(max / step - 1e-9);
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)));
}

/**
 * Largest-Triangle-Three-Buckets: picks `limit` points that keep the look of a long line, peaks included.
 * Returns indexes into `points`, first and last always among them.
 */
export function thin(points: readonly Point[], limit: number): number[] {
  const n = points.length;
  if (n <= limit || limit < 3) return points.map((_, i) => i);
  const size = (n - 2) / (limit - 2);
  const picked = [0];
  for (let b = 0; b < limit - 2; b++) {
    const from = Math.floor(b * size) + 1;
    const to = Math.floor((b + 1) * size) + 1;
    const end = Math.min(Math.floor((b + 2) * size) + 1, n);
    let mx = 0;
    let my = 0;
    for (let i = to; i < end; i++) {
      mx += points[i].x / (end - to);
      my += points[i].y / (end - to);
    }
    const a = points[picked[picked.length - 1]];
    let best = from;
    let largest = -1;
    for (let i = from; i < to; i++) {
      const area = Math.abs((a.x - mx) * (points[i].y - a.y) - (a.x - points[i].x) * (my - a.y));
      if (area > largest) {
        largest = area;
        best = i;
      }
    }
    picked.push(best);
  }
  picked.push(n - 1);
  return picked;
}

/** "M x y L x y …" with coordinates cut to a tenth of a pixel. */
export function linePath(points: readonly Point[]): string {
  return points.map(({ x, y }, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
}

/** Index of the value closest to `x` in an ascending list. */
export function nearestIndex(xs: readonly number[], x: number): number {
  let lo = 0;
  let hi = xs.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= x) lo = mid;
    else hi = mid;
  }
  return Math.abs(xs[hi] - x) < Math.abs(x - xs[lo]) ? hi : lo;
}

/** "−1,250", "2.5": thousands separators, a real minus sign, and no zeros after the last decimal. */
export function formatNumber(value: number, decimals = 2): string {
  const text = Math.abs(value).toLocaleString('en-US', { maximumFractionDigits: decimals });
  return value < 0 && /[1-9]/.test(text) ? `\u2212${text}` : text;
}

/** Decimals it takes to write each of the values in full. */
export const decimalsOf = (values: readonly number[]): number => Math.max(0, ...values.map((v) => (String(v).split('.')[1] ?? '').length));
