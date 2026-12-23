import { describe, expect, it } from 'vitest';
import { classFromName, COMBO_CLASS, COMBO_COUNT, COMBOS, comboIndex, newDeck, parseCards, seededRng, shuffle } from './cards';
import { equities, rangeEquity } from './equity';
import { naiveScore } from './testing';
import type { Card, Hole } from './types';

const hole = (text: string): Hole => {
  const [a, b] = parseCards(text);
  return [a, b];
};
const shares = (holes: readonly string[], board: string): number[] =>
  equities(holes.map(hole), parseCards(board)).map((e) => e.equity);

/** Every way to finish the board, scored the slow way. */
function naiveEquities(holes: readonly Hole[], board: readonly Card[]): number[] {
  const deck = newDeck().filter((card) => !board.includes(card) && !holes.flat().includes(card));
  let boards = [[...board]];
  while (boards[0].length < 5)
    boards = boards.flatMap((cards) =>
      deck.filter((card) => cards.length === board.length || card > cards[cards.length - 1]).map((card) => [...cards, card]),
    );
  const won = holes.map(() => 0);
  for (const full of boards) {
    const scores = holes.map((h) => naiveScore([...h, ...full]));
    const best = Math.max(...scores);
    const winners = scores.filter((s) => s === best).length;
    scores.forEach((s, i) => (won[i] += s === best ? 1 / winners : 0));
  }
  return won.map((w) => w / boards.length);
}

/** Weights for all combinations of the named classes. */
function range(...names: string[]): Float32Array {
  const classes = names.map(classFromName);
  return Float32Array.from({ length: COMBO_COUNT }, (_, combo) => (classes.includes(COMBO_CLASS[combo]) ? 1 : 0));
}

describe('equities', () => {
  it('reads the winner off a full board', () => {
    expect(equities([hole('Ah Kd'), hole('9s 9c')], parseCards('Kc 7d 2s 3h 9h'))).toEqual([
      { equity: 0, win: 0, tie: 0 },
      { equity: 1, win: 1, tie: 0 },
    ]);
    expect(equities([hole('Ah Kd'), hole('As Kc'), hole('2h 3h')], parseCards('Qc Js 2d 7h 7c'))).toEqual([
      { equity: 0, win: 0, tie: 0 },
      { equity: 0, win: 0, tie: 0 },
      { equity: 1, win: 1, tie: 0 },
    ]);
    expect(equities([hole('Ah Kd'), hole('As Kc')], parseCards('Qc Js 2d 7h 7c'))).toEqual([
      { equity: 0.5, win: 0, tie: 1 },
      { equity: 0.5, win: 0, tie: 1 },
    ]);
  });

  it('counts outs on the turn', () => {
    // Nine hearts out of 44 unseen cards.
    expect(shares(['Jh 9h', 'Kd Qs'], 'Kh 8h 3c 2s')[0]).toBeCloseTo(9 / 44, 12);
    // Six pair outs and an open-ended straight draw: 3 + 3 + 8.
    expect(shares(['Jd Tc', 'As Ah'], '9h 8c 3d 2s')[0]).toBeCloseTo(8 / 44, 12);
  });

  it('is exact from the flop on', () => {
    const rng = seededRng(11);
    for (let i = 0; i < 12; i++) {
      const cards = shuffle(newDeck(), rng);
      const players = 2 + (i % 3);
      const holes = Array.from({ length: players }, (_, p): Hole => [cards[2 * p], cards[2 * p + 1]]);
      const board = cards.slice(2 * players, 2 * players + 3 + (i % 2));
      const expected = naiveEquities(holes, board);
      equities(holes, board).forEach((e, p) => {
        expect(e.equity).toBeCloseTo(expected[p], 10);
        expect(e.win + e.tie).toBeGreaterThanOrEqual(e.equity - 1e-12);
      });
    }
  });

  it('comes close before the flop', () => {
    // Exact values from all 1,712,304 boards; the sample may be three standard errors off.
    expect(Math.abs(shares(['As Ks', 'Qh Qd'], '')[0] - 0.46214)).toBeLessThan(0.0067);
    expect(Math.abs(shares(['As Ah', 'Kd Kc'], '')[0] - 0.81255)).toBeLessThan(0.0053);
    expect(Math.abs(shares(['Ah Kd', 'As Kc'], '')[0] - 0.5)).toBeLessThan(0.0067);
  });

  it('always gives the same answer to the same question', () => {
    const ask = (): unknown => equities([hole('As Ks'), hole('Qh Qd'), hole('7c 2d')], [], 2_000);
    expect(ask()).toEqual(ask());
  });

  it('hands out the whole pot', () => {
    const total = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
    expect(total(shares(['As Ks', 'Qh Qd', '7c 2d'], ''))).toBeCloseTo(1, 10);
    expect(total(shares(['As Ks', 'Qh Qd', '7c 2d'], 'Kd 8d 3s'))).toBeCloseTo(1, 10);
  });
});

describe('rangeEquity', () => {
  /** The same from single match-ups. */
  function average(hero: Hole, weights: ArrayLike<number>, board: readonly Card[]): number {
    let won = 0;
    let mass = 0;
    COMBOS.forEach((villain, combo) => {
      if (weights[combo] === 0 || villain.some((card) => hero.includes(card) || board.includes(card))) return;
      won += weights[combo] * equities([hero, villain], board)[0].equity;
      mass += weights[combo];
    });
    return won / mass;
  }

  it('is the average over the range', () => {
    const weights = range('AA', 'KK', 'AKs', 'AKo', '76s', 'QJs');
    weights[comboIndex(...hole('Kh Kc'))] = 0.25;
    const hero = hole('Qs Qd');
    const river = parseCards('Kd 8s 5s 2c 3h');
    expect(rangeEquity(hero, weights, river)).toBeCloseTo(average(hero, weights, river), 10);
    expect(rangeEquity(hero, weights, river.slice(0, 4))).toBeCloseTo(average(hero, weights, river.slice(0, 4)), 10);
    expect(rangeEquity(hero, weights, river.slice(0, 3))).toBeCloseTo(average(hero, weights, river.slice(0, 3)), 2);
  });

  it('comes close before the flop', () => {
    const everything = new Float32Array(COMBO_COUNT).fill(1);
    expect(Math.abs(rangeEquity(hole('As Ah'), everything, []) - 0.852)).toBeLessThan(0.008);
    expect(Math.abs(rangeEquity(hole('7c 2d'), everything, []) - 0.3458)).toBeLessThan(0.0105);
    expect(Math.abs(rangeEquity(hole('Jh Js'), range('AKs', 'AKo'), []) - 0.56148)).toBeLessThan(0.0105);
  });

  it('is even when no hand of the range is possible', () => {
    expect(rangeEquity(hole('As Ah'), new Float32Array(COMBO_COUNT), [])).toBe(0.5);
    const onlyMine = new Float32Array(COMBO_COUNT);
    onlyMine[comboIndex(...hole('As Kd'))] = 1;
    expect(rangeEquity(hole('As Ah'), onlyMine, parseCards('2c 3c 4c'))).toBe(0.5);
  });
});
