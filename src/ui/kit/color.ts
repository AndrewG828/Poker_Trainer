/* color.ts : is dark or white text easier to read on a colour? */

export const INK_DARK = '#101318';
export const INK_LIGHT = '#FFFFFF';

/** Contrast that text of ordinary size needs. */
export const READABLE = 4.5;
/** A letter on an avatar is large and bold, and white on a saturated colour reads better than its ratio says. */
const LETTER = 3.3;

/** WCAG relative luminance of "#RRGGBB". */
export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** White as long as it has the contrast that is asked for, near-black on everything lighter. Labels ask for READABLE. */
export function inkOn(hex: string, needed: number = LETTER): typeof INK_DARK | typeof INK_LIGHT {
  return contrast(hex, INK_LIGHT) >= needed ? INK_LIGHT : INK_DARK;
}
