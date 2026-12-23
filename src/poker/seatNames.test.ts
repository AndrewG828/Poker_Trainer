import { describe, expect, it } from 'vitest';
import { SEAT_NAMES } from './seatNames';

const all = Object.values(SEAT_NAMES);

describe('SEAT_NAMES', () => {
  it('no name stands for two seats', () => {
    for (const key of ['short', 'long', 'title', 'spoken', 'at', 'from'] as const) {
      expect(new Set(all.map((names) => names[key].toLowerCase())).size).toBe(8);
    }
  });

  it('reads well in a sentence', () => {
    const { UTG, BTN, CO } = SEAT_NAMES;
    expect(`You are ${CO.at}, and the ${BTN.long} called a raise ${CO.from}`).toBe('You are in the cutoff, and the button called a raise from the cutoff');
    expect([UTG.at, BTN.at, SEAT_NAMES['+1'].at]).toEqual(['under the gun', 'on the button', 'in the UTG+1 seat']);
  });

  it('can be said aloud', () => {
    for (const { spoken } of all) expect(spoken).toMatch(/^[a-z ]+$/);
  });
});
