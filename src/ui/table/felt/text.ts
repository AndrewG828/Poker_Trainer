/** Sizes of the text at the table, and the room it takes. Known in advance, so that nothing has to be measured on the page. */
import type { Mode, TableLayout } from './layout';

/** Font sizes in px. */
export interface TextSizes {
  /** First line of a plate, side pots. */
  readonly caption: number;
  /** Second line of a plate. */
  readonly figure: number;
  readonly bet: number;
  readonly pot: number;
  readonly position: number;
}

/** At scale 1. */
const DRAWN: Readonly<Record<Mode, TextSizes>> = {
  portrait: { caption: 11, figure: 13, bet: 13, pot: 15, position: 10 },
  desktop: { caption: 13, figure: 17, bet: 16, pot: 19, position: 11 },
  landscape: { caption: 11, figure: 13, bet: 13, pot: 15, position: 10 },
};

/** Nothing gets smaller than this, however small the table is. */
const SMALLEST: TextSizes = { caption: 11, figure: 12, bet: 12, pot: 13, position: 10 };

export function textSizes({ mode, seatScale }: Pick<TableLayout, 'mode' | 'seatScale'>): TextSizes {
  const size = (of: keyof TextSizes): number => Math.max(SMALLEST[of], Math.round(DRAWN[mode][of] * seatScale * 2) / 2);
  return { caption: size('caption'), figure: size('figure'), bet: size('bet'), pot: size('pot'), position: size('position') };
}

/** em for the unit after an amount, with the gap before it. */
const UNIT = 1.12;

/** Width of an amount in em. Digits and signs are all equally wide in the font for numbers. */
export const widthOf = (amount: string, hasUnit = false): number =>
  [...amount].reduce((sum, char) => sum + (char === '.' || char === ',' ? 0.256 : char === '%' ? 1 : 0.637), hasUnit ? UNIT : 0);

/** No amount needs more room than these: all the chips of a player, and those of a whole table, at the highest stakes. */
export const WIDEST = { bet: '$40,000', pot: '$320,000' } as const;

/** The size at which something `em` wide fits into `width` px: `size`, or as much less as it takes. */
export const fitted = (em: number, size: number, width: number): number => Math.max(SMALLEST.caption, Math.min(size, width / em));

/** Width of a position in em, "UTG+1" for example, with the gap after it. */
const besideWidth = (position: string): number => [...position].reduce((sum, char) => sum + (char === '1' ? 0.45 : char === '+' ? 0.66 : 0.71), 0.4);

/** Whether an amount in its usual size leaves room for the position beside it. */
export const hasRoomFor = (amount: string, position: string, { figure, position: small }: TextSizes, width: number): boolean =>
  figure * widthOf(amount) + small * besideWidth(position) <= width;
