/** Where everybody sits at the small table, in percent of its width and height. The player sits at the bottom. */

export interface Place {
  readonly x: number;
  readonly y: number;
  /** The chips in front of the seat. */
  readonly betX: number;
  readonly betY: number;
}

const place = (x: number, y: number, betX: number, betY: number): Place => ({ x, y, betX, betY });
const mirrored = ({ x, y, betX, betY }: Place): Place => place(100 - x, y, 100 - betX, betY);

const TOP = place(50, 11, 50, 29);
/** The left side by number of players, from the bottom to the top. */
const LEFT: Readonly<Record<number, readonly Place[]>> = {
  3: [place(15, 26, 31, 39)],
  4: [place(9, 46, 26, 46)],
  5: [place(9, 58, 26, 54), place(28, 12, 34, 30)],
  6: [place(9, 67, 26, 60), place(12, 26, 28, 36)],
  7: [place(11, 72, 27, 63), place(8, 35, 25, 40), place(33, 11, 38, 29)],
  8: [place(16, 79, 27, 63), place(8, 47, 25, 45), place(23, 15, 32, 31)],
};

/** The seats of the others, clockwise from the player: the first one is the next to act after them. */
export function placesFor(players: number): readonly Place[] {
  const left = LEFT[players] ?? [];
  return [...left, ...(players % 2 === 0 ? [TOP] : []), ...left.map(mirrored).reverse()];
}
