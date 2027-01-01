import { describe, expect, it } from 'vitest';
import type { FriendsSetup } from '@/online/protocol';
import { company, friend } from './testing';
import { canDeal, filling, interruption, listed, placeOf, TROUBLES, whoIsHere } from './words';

const [ann, sam] = company().people;
const setup = (players: number, bots: FriendsSetup['bots']): FriendsSetup => ({ players, bots, depth: 100, hints: false });

describe('words for a table with friends', () => {
  it('names a few, and counts the others', () => {
    expect([[], ['Ann'], ['Ann', 'Sam'], ['Ann', 'Sam', 'Kim'], ['Ann', 'Sam', 'Kim', 'Bo']].map((names) => listed(names))).toEqual(['', 'Ann', 'Ann and Sam', 'Ann, Sam and Kim', 'Ann, Sam and 2 others']);
    expect(listed(['Ann', 'Sam', 'Kim'], 2)).toBe('Ann and 2 others');
  });

  it('says who takes the seats that are left', () => {
    expect(filling(company({ setup: setup(6, 'gto') }))).toBe('Bots take the 4 free seats.');
    expect(filling(company({ setup: setup(3, 'mixed') }))).toBe('A bot takes the free seat.');
    expect(filling(company({ setup: setup(6, 'none') }))).toBe('4 seats are still free.');
    expect(filling(company({ setup: setup(2, 'gto') }))).toBe('Every seat is taken.');
  });

  it('counts no bot as a taken seat, and nobody who waits for one', () => {
    const people = [ann, sam, friend('Otis', { isBot: true }), friend('Kim', { place: 'waiting' })];
    expect(filling(company({ people, setup: setup(4, 'gto') }))).toBe('Bots take the 2 free seats.');
  });

  it('needs two for a hand, of whom one may be a bot', () => {
    const alone = [ann];
    expect(canDeal(company({ people: alone, setup: setup(2, 'none') }))).toBe(false);
    expect(canDeal(company({ people: alone, setup: setup(2, 'gto') }))).toBe(true);
    expect(canDeal(company({ setup: setup(2, 'none') }))).toBe(true);
    expect(canDeal(company({ people: [ann, { ...sam, place: 'gone' }], setup: setup(2, 'none') }))).toBe(false);
  });

  it('names everybody who has come, and nobody who only waits or is gone', () => {
    const others = [friend('Kim'), friend('Bo', { place: 'gone' }), friend('Lu', { place: 'waiting' }), friend('Otis', { isBot: true })];
    expect(whoIsHere(company())).toBe('Ann is at the table');
    expect(whoIsHere(company({ people: [ann, sam, ...others] }))).toBe('Ann and Kim are at the table');
    expect(whoIsHere(company({ people: [sam] }))).toBe('');
  });

  it('puts the own line before the one of the dealer', () => {
    expect(interruption(company())).toBeNull();
    expect(interruption(company({ isHostHere: false }))).toBe('Ann is not connected. The table waits until they open or tap the page.');
    expect(interruption(company({ isHostHere: false, isConnected: false }))).toBe('Connecting again…');
  });

  it('says nothing about somebody who simply plays', () => {
    expect([sam, friend('Kim', { place: 'gone' })].map(placeOf)).toEqual([null, 'No connection']);
  });

  it('is short: two sentences for every trouble', () => {
    for (const { title, text } of Object.values(TROUBLES)) {
      expect(title).not.toMatch(/[.!]$/);
      expect(text.match(/[.!?](\s|$)/g)!.length).toBeLessThanOrEqual(2);
    }
  });
});
