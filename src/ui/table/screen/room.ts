/** How the table makes room for a card of the coach. */

interface Place {
  readonly x: number;
  readonly y: number;
}

interface Box extends Place {
  readonly width: number;
  readonly height: number;
}

interface Room extends Place {
  /** What stays of the size of the table. `x` and `y` say how far its upper left corner moves. */
  readonly scale: number;
}

/** Air between the board and a card under it. */
const AIR = 10;
/** Giving way by less than this is not worth a movement: then there is a little less air. */
const HARDLY = 0.03;

/**
 * Small enough for the whole board to stand free, above the card or beside it, whichever leaves more of the table.
 * `boardEnd` is the lower edge of the board, counted from the top of the table. The table never becomes larger than `most`.
 */
export function roomFor(card: Place, table: Box, boardEnd: number, most = 1): Room {
  const above = (card.y - AIR - table.y) / boardEnd;
  const beside = (card.x - table.x) / table.width;
  const isAbove = above > beside;
  const free = isAbove ? above : beside;
  const hardly = isAbove ? Math.min(HARDLY, AIR / boardEnd) : HARDLY;
  const scale = free < 1 - hardly ? Math.min(most, free) : most;
  const spare = 1 - scale;
  return isAbove ? { scale, x: (table.width * spare) / 2, y: 0 } : { scale, x: 0, y: (table.height * spare) / 2 };
}
