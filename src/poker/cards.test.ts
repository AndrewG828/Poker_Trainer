import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  cardName,
  classCells,
  classCombos,
  classFromName,
  className,
  classOf,
  COMBO_CLASS,
  comboIndex,
  COMBOS,
  newDeck,
  parseCard,
  parseCards,
  secureRng,
  seededRng,
  shuffle,
  type Rng,
} from './cards';

describe('cards', () => {
  it('names and reads all 52 cards', () => {
    expect(newDeck().map(cardName).join(' ')).toMatch(/^2c 2d 2h 2s 3c .* As$/);
    for (const card of newDeck()) expect(parseCard(cardName(card))).toBe(card);
    expect(parseCard('Ah')).toBe(12 * 4 + 2);
    expect(parseCards('Ah Kd 7c').map(cardName)).toEqual(['Ah', 'Kd', '7c']);
    expect(parseCards('ahKD,7c')).toEqual(parseCards('Ah Kd 7c'));
    expect(parseCards('')).toEqual([]);
  });

  it.each(['', 'A', 'Ax', '1h', 'Ahh', '10h'])('rejects "%s"', (text) => {
    expect(() => parseCard(text)).toThrow('Not a card');
  });
});

describe('combinations', () => {
  it('numbers every pair of cards once', () => {
    expect(COMBOS).toHaveLength(1326);
    COMBOS.forEach(([low, high], index) => {
      expect(low).toBeLessThan(high);
      expect(comboIndex(low, high)).toBe(index);
      expect(comboIndex(high, low)).toBe(index);
    });
  });
});

describe('starting hands', () => {
  const index = (cards: string): number => classOf(...(parseCards(cards) as [number, number]));

  it('puts suited hands above the diagonal and offsuit hands below', () => {
    expect(index('Ah Ac')).toBe(0);
    expect(index('Ah Kh')).toBe(1);
    expect(index('Kh Ah')).toBe(1);
    expect(index('Ah Kd')).toBe(13);
    expect(index('2h 2c')).toBe(168);
    expect(index('7h 2h')).toBe(7 * 13 + 12);
    expect(index('7h 2c')).toBe(12 * 13 + 7);
  });

  it('has a name and a size for each cell', () => {
    expect(['AA', 'AKs', 'AKo', '77', 'T9s', '72o'].map((name) => className(classFromName(name)))).toEqual([
      'AA',
      'AKs',
      'AKo',
      '77',
      'T9s',
      '72o',
    ]);
    const counts = new Array<number>(169).fill(0);
    for (const cell of COMBO_CLASS) counts[cell]++;
    classCells.forEach((cell, i) => {
      expect(cell.index).toBe(i);
      expect(cell.row * 13 + cell.col).toBe(i);
      expect(classFromName(cell.name)).toBe(i);
      expect(classCombos(i)).toBe(counts[i]);
      expect(cell.combos).toBe({ pair: 6, suited: 4, offsuit: 12 }[cell.kind]);
    });
    expect(() => classFromName('KAs')).toThrow('Not a starting hand');
  });
});

describe('randomness', () => {
  it('shuffles without losing cards and leaves the input alone', async () => {
    await fc.assert(
      fc.property(fc.integer(), (seed) => {
        const deck = newDeck();
        const mixed = shuffle(deck, seededRng(seed));
        expect(deck).toEqual(newDeck());
        expect([...mixed].sort((a, b) => a - b)).toEqual(deck);
      }),
    );
  });

  it('repeats itself for the same seed only', () => {
    const order = (seed: number): string => shuffle(newDeck(), seededRng(seed)).join();
    expect(order(7)).toBe(order(7));
    expect(new Set(Array.from({ length: 200 }, (_, seed) => order(seed))).size).toBe(200);
  });

  /** Chi-squared of the counts against a uniform distribution. */
  const spread = (counts: readonly number[]): number => {
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
    return counts.reduce((sum, n) => sum + (n - mean) ** 2 / mean, 0);
  };

  it.each<[string, () => Rng]>([
    ['secureRng', secureRng],
    ['seededRng', () => seededRng(42)],
  ])('%s is uniform', (_, make) => {
    const rng = make();
    // 99.99% bounds for 5, 51 and 9 degrees of freedom.
    const six = new Array<number>(6).fill(0);
    for (let i = 0; i < 60_000; i++) six[rng.below(6)]++;
    expect(spread(six)).toBeLessThan(26);
    const first = new Array<number>(52).fill(0);
    for (let i = 0; i < 20_000; i++) first[shuffle(newDeck(), rng)[0]]++;
    expect(spread(first)).toBeLessThan(97);
    const tenths = new Array<number>(10).fill(0);
    for (let i = 0; i < 50_000; i++) {
      const x = rng.unit();
      expect(x >= 0 && x < 1).toBe(true);
      tenths[Math.floor(x * 10)]++;
    }
    expect(spread(tenths)).toBeLessThan(34);
  });

  it('handles the limits of below()', () => {
    const rng = seededRng(1);
    expect(rng.below(1)).toBe(0);
    for (let i = 0; i < 100; i++) expect(rng.below(2 ** 31)).toBeLessThan(2 ** 31);
    expect(() => rng.below(0)).toThrow(RangeError);
  });
});
