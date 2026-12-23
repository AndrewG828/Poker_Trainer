import { describe, expect, it } from 'vitest';
import { classFromName } from '@/poker/cards';
import { fitSetup, placeQuery, type Query, readPlace } from './address';

const index = { players: [2, 3, 4, 5, 6], depths: [20, 50, 100] };
const before = { players: 6, depth: 50, line: 'ffr' };

describe('readPlace', () => {
  it('reads what an address says', () => {
    expect(readPlace({ players: '5', depth: '100', line: 'fr', hand: 'ajo' }, index, before)).toEqual({ players: 5, depth: 100, line: 'fr', hand: classFromName('AJo') });
  });

  it('goes on where the player was when the address says nothing', () => {
    expect(readPlace({}, index, before)).toEqual({ ...before, hand: null });
  });

  it('starts at the first player when only the table is given', () => {
    expect(readPlace({ players: '3' }, index, before)).toEqual({ players: 3, depth: 50, line: '', hand: null });
  });

  it.each<Query>([{ players: '99', depth: '-3' }, { players: 'six', depth: '1e9' }, { line: '<script>' }, { line: 'ffZZr', hand: 'ZZ' }])('makes sense of nonsense: %j', (query) => {
    const place = readPlace(query, index, before);
    expect(index.players).toContain(place.players);
    expect(index.depths).toContain(place.depth);
    expect(place.line).toMatch(/^[fcra]*$/);
    expect(place.hand).toBeNull();
  });

  it('comes back from the address as it went in', () => {
    const place = { players: 4, depth: 20, line: 'ra', hand: 0 };
    expect(readPlace(placeQuery(place), index, before)).toEqual(place);
  });
});

it('fits a setup to the charts that are there', () => {
  expect(fitSetup(index, { players: 8, depth: 200 })).toEqual({ players: 6, depth: 100 });
  expect(fitSetup({ players: [2], depths: [100] }, { players: 6, depth: 12 })).toEqual({ players: 2, depth: 100 });
});
