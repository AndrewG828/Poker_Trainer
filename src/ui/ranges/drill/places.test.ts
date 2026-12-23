import { describe, expect, it } from 'vitest';
import { placesFor } from './places';

describe('placesFor', () => {
  it('has a place for everybody but the player, each side the mirror of the other', () => {
    for (let players = 2; players <= 8; players++) {
      const places = placesFor(players);
      expect(places).toHaveLength(players - 1);
      expect(places.map(({ x }) => 100 - x).reverse()).toEqual(places.map(({ x }) => x));
      expect(places.map(({ y }) => y).reverse()).toEqual(places.map(({ y }) => y));
    }
  });

  it('goes round clockwise: up on the left, down on the right', () => {
    const [first, ...rest] = placesFor(6);
    expect(first.x).toBeLessThan(50);
    expect(first.y).toBeGreaterThan(rest[0].y);
    expect(rest.at(-1)?.x).toBeGreaterThan(50);
  });
});
