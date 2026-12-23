/** The eight chairs of the drawn table, counted clockwise from the player's own at the bottom. */

export const CHAIRS = 8;

/** Width of the drawn table in heights. The style sheet draws it with the same ratio. */
export const RATIO = 2.1;

export interface Point {
  /** Percent of the table's width and height. */
  readonly x: number;
  readonly y: number;
}

/** Where the chairs stand: the same distance apart along the edge of a table with straight long sides and round ends. */
export const PLACES: readonly Point[] = Array.from({ length: CHAIRS }, (_, chair) => placeOf(chair));

function placeOf(chair: number): Point {
  // One quarter in units of half the height: from the middle of a long side to the tip of a round end. The others are its mirror images.
  const straight = RATIO - 1;
  const spacing = (straight + Math.PI / 2) / 2;
  const along = Math.min(chair % 4, (CHAIRS - chair) % 4) * spacing;
  const angle = Math.max(0, along - straight);
  const x = (Math.min(along, straight) + Math.sin(angle)) / RATIO;
  const y = Math.cos(angle);
  const isLeft = chair <= CHAIRS / 2;
  const isNear = chair < 2 || chair > CHAIRS - 2;
  return { x: 50 + (isLeft ? -50 : 50) * x, y: 50 + (isNear ? 50 : -50) * y };
}

/** The chairs that are taken when that many people play: spread evenly around the table. */
export const chairsFor = (players: number): readonly number[] => Array.from({ length: players - 1 }, (_, i) => Math.round(((i + 1) * CHAIRS) / players));

/** Somebody sits down, or gets up. The last opponent stays. */
export function setChair(taken: readonly number[], chair: number, sits: boolean): readonly number[] {
  if (chair === 0 || taken.includes(chair) === sits) return taken;
  if (sits) return [...taken, chair].sort((a, b) => a - b);
  return taken.length > 1 ? taken.filter((other) => other !== chair) : taken;
}

/** The chair within reach of a finger, or null. `x` and `y` are px inside a table of `width` × `height` px. */
export function chairAt(x: number, y: number, width: number, height: number, reach: number): number | null {
  const distances = PLACES.map((place) => Math.hypot((place.x / 100) * width - x, (place.y / 100) * height - y));
  const nearest = distances.indexOf(Math.min(...distances));
  return distances[nearest] <= reach ? nearest : null;
}

/** All points about `gap` px apart on the way from one point to the next. A fast finger reports only a few of them. */
export function pointsBetween([x0, y0]: readonly [number, number], [x1, y1]: readonly [number, number], gap: number): readonly (readonly [number, number])[] {
  const count = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / gap));
  return Array.from({ length: count }, (_, i) => [x0 + ((x1 - x0) * (i + 1)) / count, y0 + ((y1 - y0) * (i + 1)) / count] as const);
}
