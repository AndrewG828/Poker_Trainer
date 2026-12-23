import { describe, expect, it } from 'vitest';
import { classFromName, COMBO_COUNT, COMBOS, comboIndex, parseCards, seededRng, type Rng } from './cards';
import { equities, rangeEquity } from './equity';
import { allHands, averageOver, fromGrid, massAgainst, massOf, massWithout, Runouts, toGrid, type Range } from './ranges';
import type { Card, Hole } from './types';

const combo = (text: string): number => {
  const [a, b] = parseCards(text);
  return comboIndex(a, b);
};

/** A range with random weights, a third of them zero. */
function randomRange(seed: number, dead: readonly Card[]): Range {
  const rng = seededRng(seed);
  return allHands(dead).map((w) => (rng.below(3) === 0 ? 0 : w * rng.unit()));
}

const grid = (...names: string[]): number[] => {
  const cells = names.map(classFromName);
  return Array.from({ length: 169 }, (_, i) => (cells.includes(i) ? 1 : 0));
};

describe('ranges', () => {
  it('leave out hands that need a dead card', () => {
    const range = allHands(parseCards('Ah Kd 7c'));
    expect(massOf(range)).toBe((49 * 48) / 2);
    expect(range[combo('Ah As')]).toBe(0);
    expect(range[combo('Ad As')]).toBe(1);
  });

  it('go to the grid and back', () => {
    const cells = Array.from({ length: 169 }, (_, i) => i / 168);
    toGrid(fromGrid(cells), allHands()).forEach((value, i) => expect(value).toBeCloseTo(cells[i], 6));
    const board = parseCards('Ah Ad 7c');
    expect(toGrid(allHands(), allHands(board))[classFromName('AA')]).toBe(1);
    expect(toGrid(allHands(board), allHands())[classFromName('AA')]).toBeCloseTo(1 / 6, 10);
    expect(toGrid(allHands(), allHands(parseCards('Ah Ad As')))[classFromName('AA')]).toBe(0);
  });

  it('know how much of a range is possible against each hand', () => {
    const range = randomRange(3, []);
    const against = massAgainst(range);
    for (const mine of [0, 17, 500, 1325]) {
      const expected = COMBOS.reduce(
        (sum, [a, b], i) => sum + (COMBOS[mine].includes(a) || COMBOS[mine].includes(b) ? 0 : range[i]),
        0,
      );
      expect(against[mine]).toBeCloseTo(expected, 3);
      expect(massWithout(range, COMBOS[mine])).toBeCloseTo(expected, 3);
    }
  });

  it('average values by weight', () => {
    const range = new Float32Array(COMBO_COUNT);
    range[3] = 1;
    range[8] = 0.5;
    expect(averageOver(range, Float32Array.from({ length: COMBO_COUNT }, (_, i) => i))).toBeCloseTo(7 / 1.5, 6);
    expect(averageOver(new Float32Array(COMBO_COUNT), range)).toBe(0);
  });
});

/** A few hands that are possible with these cards gone. */
function someHands(count: number, dead: readonly Card[], rng: Rng): Hole[] {
  const hands: Hole[] = [];
  while (hands.length < count) {
    const hole = COMBOS[rng.below(COMBO_COUNT)];
    if (!hole.some((card) => dead.includes(card))) hands.push(hole);
  }
  return hands;
}

describe('Runouts', () => {
  it.each(['Kd 8s 5s 2c 3h', 'Qh Jh Th 9h 2c', 'Ah Kh Qh Jh Th', 'Kd 8s 5s 2c', '7h 7d 7s 2c'])(
    'are exact on %s',
    (text) => {
      const board = parseCards(text);
      const range = randomRange(7, board);
      const shares = new Runouts(board).shares([{ range }]);
      for (const hero of someHands(12, board, seededRng(5)))
        expect(shares[comboIndex(...hero)]).toBeCloseTo(rangeEquity(hero, range, board), 5);
    },
  );

  it.each(['Kd 8s 5s', 'Jh Th 9c', '7c 7d 2s'])('come close on %s', (text) => {
    const board = parseCards(text);
    const range = allHands(board).map((w, i) => (i % 4 === 0 ? w : 0));
    const shares = new Runouts(board).shares([{ range }]);
    const errors = someHands(25, board, seededRng(9)).map((hero) => {
      const villains = COMBOS.filter((villain, i) => range[i] > 0 && !villain.some((card) => hero.includes(card)));
      const won = villains.reduce((sum, villain) => sum + equities([hero, villain], board)[0].equity, 0);
      return Math.abs(shares[comboIndex(...hero)] - won / villains.length);
    });
    expect(Math.max(...errors)).toBeLessThan(0.05);
    expect(Math.sqrt(errors.reduce((sum, e) => sum + e * e, 0) / errors.length)).toBeLessThan(0.02);
  });

  it('come close before the flop', () => {
    const runouts = new Runouts([]);
    // Exact values from all boards.
    const equity = (name: string, ...against: string[]): number =>
      toGrid(runouts.shares([{ range: against.length > 0 ? fromGrid(grid(...against)) : allHands() }]), allHands())[
        classFromName(name)
      ];
    expect(Math.abs(equity('AA') - 0.852)).toBeLessThan(0.02);
    expect(Math.abs(equity('72o') - 0.3458)).toBeLessThan(0.02);
    expect(Math.abs(equity('JJ', 'AKs', 'AKo') - 0.56148)).toBeLessThan(0.02);
    expect(Math.abs(equity('KK', 'AA') - 0.1805)).toBeLessThan(0.02);
  });

  it('multiply opponents', () => {
    const board = parseCards('Kd 8s 5s 2c 3h');
    const runouts = new Runouts(board);
    const [a, b] = [{ range: randomRange(1, board) }, { range: randomRange(2, board) }];
    const [one, two, both] = [runouts.shares([a]), runouts.shares([b]), runouts.shares([a, b])];
    for (const hero of someHands(20, board, seededRng(4))) {
      const i = comboIndex(...hero);
      expect(both[i]).toBeCloseTo(one[i] * two[i], 5);
    }
  });

  it.each(['', 'Kd 8s 5s', 'Kd 8s 5s 2c', 'Kd 8s 5s 2c 3h'])('say the same about a single hand on "%s"', (text) => {
    const board = parseCards(text);
    const runouts = new Runouts(board);
    const range = randomRange(6, board);
    const folds = randomRange(7, []);
    const opponents = [{ range }, { range: randomRange(8, board), folds }, { range, folds }];
    const shares = runouts.shares(opponents);
    for (const hero of someHands(6, board, seededRng(2)))
      expect(runouts.shareOf(comboIndex(...hero), opponents)).toBeCloseTo(shares[comboIndex(...hero)], 5);
  });

  it('count an opponent who folds as beaten', () => {
    const board = parseCards('Kd 8s 5s 2c 3h');
    const runouts = new Runouts(board);
    const range = randomRange(1, board);
    const folds = new Float32Array(COMBO_COUNT).fill(0.4);
    const [staying, folding] = [runouts.shares([{ range }]), runouts.shares([{ range, folds }])];
    for (const hero of someHands(20, board, seededRng(4))) {
      const i = comboIndex(...hero);
      expect(folding[i]).toBeCloseTo(0.4 + 0.6 * staying[i], 5);
    }
  });
});
