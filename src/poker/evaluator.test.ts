import { describe, expect, it } from 'vitest';
import { cardName, newDeck, parseCards, seededRng, shuffle } from './cards';
import { describeHole, evaluate, holding, score, scoreMasks, type Holding } from './evaluator';
import { naiveScore } from './testing';
import type { Card, HandCategory, Hole } from './types';

const value = (cards: string): number => score(parseCards(cards));
const hole = (cards: string): Hole => parseCards(cards) as unknown as Hole;

describe('score', () => {
  it('ranks known hands', () => {
    const ladder = [
      '7h 5d 4c 3s 2h', // the worst hand there is
      'Ah Qd 9c 5s 3h',
      'Ah Kd 9c 5s 3h',
      '2h 2d Ac Ks Qh',
      'Ah Ad 4c 3s 2h',
      '3h 3d 2c 2s Ah',
      'Ah Ad Kc Ks 2h',
      'Ah Ad Kc Ks 3h',
      '2h 2d 2c As Kh',
      'Ah 2d 3c 4s 5h', // the wheel is the lowest straight
      '2h 3d 4c 5s 6h',
      'Th Jd Qc Ks Ah',
      '7h 5h 4h 3h 2h',
      'Ah Kh Qh Jh 9h',
      '2h 2d 2c 3s 3h',
      '2h 2d 2c As Ah',
      '3h 3d 3c 2s 2h',
      '2h 2d 2c 2s Ah',
      'Ah Ad Ac As 2h',
      'Ah 2h 3h 4h 5h', // steel wheel
      '2h 3h 4h 5h 6h',
      'Th Jh Qh Kh Ah',
    ].map(value);
    expect(ladder).toEqual([...ladder].sort((a, b) => a - b));
    expect(new Set(ladder).size).toBe(ladder.length);
  });

  it('ties hands that differ only in suits or in cards that do not play', () => {
    expect(value('Ah Kd Qc Js Th 2d 3c')).toBe(value('Ac Kc Qd Jh Ts 2s 4s'));
    expect(value('Ah Ad Kc Ks Qh Jd 2c')).toBe(value('Ah Ad Kc Ks Qh 3d 3c'));
    expect(value('Kh Kd 9c 9s 4h 4d Ac')).toBe(value('Kh Kd 9c 9s Ah 3d 2c'));
    expect(value('7h 7d 7c 7s Ah Ad Ac')).toBe(value('7h 7d 7c 7s Ah 3d 2c'));
  });

  it('finds the hand hidden among seven cards', () => {
    expect(value('Ah 2d 3c 4s 5h 9d 9c')).toBe(value('Ah 2d 3c 4s 5h'));
    expect(value('5h 5d 5c 6s 7h 8d 9c')).toBe(value('5h 6s 7h 8d 9c'));
    expect(value('Ah Ad Ac Ks Kh Kd 2c')).toBe(value('Ah Ad Ac Ks Kh'));
    expect(value('9h 8h 7h 6h 5h Ah Kd')).toBe(value('9h 8h 7h 6h 5h'));
    expect(value('Ah 2h 3h 4h 5h 6d 7c')).toBe(value('Ah 2h 3h 4h 5h'));
    // An ace is not low and high at once.
    expect(value('Qh Kd Ac 2s 3h')).toBeLessThan(value('Ah Ad 4c 3s 2h'));
  });

  it('agrees with a naive evaluator on 200,000 seven-card hands', () => {
    const rng = seededRng(2024);
    const deck = newDeck();
    for (let n = 0; n < 200_000; n++) {
      for (let i = 0; i < 7; i++) {
        const j = i + rng.below(52 - i);
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      const cards = deck.slice(0, 7);
      if (score(cards) !== naiveScore(cards)) throw new Error(`Wrong score for ${cards.map(cardName).join(' ')}`);
    }
  });

  it('agrees with it on five and six cards', () => {
    const rng = seededRng(2025);
    for (let n = 0; n < 20_000; n++) {
      const cards = shuffle(newDeck(), rng).slice(0, 5 + (n % 2));
      if (score(cards) !== naiveScore(cards)) throw new Error(`Wrong score for ${cards.map(cardName).join(' ')}`);
    }
  });

  /** How often each category comes up among all hands of `size` cards. */
  function census(size: number): number[] {
    const counts = new Array<number>(9).fill(0);
    const visit = (left: number, below: Card, c: number, d: number, h: number, s: number): void => {
      if (left === 0) {
        counts[scoreMasks(c, d, h, s) >> 20]++;
        return;
      }
      for (let card = left - 1; card < below; card++) {
        const rank = 1 << (card >> 2);
        const suit = card & 3;
        if (suit === 0) visit(left - 1, card, c | rank, d, h, s);
        else if (suit === 1) visit(left - 1, card, c, d | rank, h, s);
        else if (suit === 2) visit(left - 1, card, c, d, h | rank, s);
        else visit(left - 1, card, c, d, h, s | rank);
      }
    };
    visit(size, 52, 0, 0, 0, 0);
    return counts;
  }

  it('counts all 2,598,960 five-card hands right', () => {
    expect(census(5)).toEqual([1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]);
  });

  it('counts all 133,784,560 seven-card hands right', () => {
    expect(census(7)).toEqual([23294460, 58627800, 31433400, 6461620, 6180020, 4047644, 3473184, 224848, 41584]);
  });
});

describe('evaluate', () => {
  it.each<[string, HandCategory, string, string, string]>([
    ['Ah Qd 9c 5s 3h 2d 7c', 'high-card', 'High card', 'Ace high', 'Ah Qd 9c 7c 5s'],
    ['Jh Jd 9c 5s 3h 2d Ac', 'pair', 'Pair', 'Pair of jacks', 'Jh Jd Ac 9c 5s'],
    ['Kh Kd 9c 9s 4h 4d Ac', 'two-pair', 'Two pair', 'Two pair, kings and nines', 'Kh Kd 9c 9s Ac'],
    ['6h 6d 6c Qs 3h 2d Ac', 'trips', 'Three of a kind', 'Three of a kind, sixes', '6h 6d 6c Ac Qs'],
    ['5h 6d 7c 8s 9h 2d Ac', 'straight', 'Straight', 'Straight, five to nine', '9h 8s 7c 6d 5h'],
    ['Ah 2d 3c 4s 5h Kd Kc', 'straight', 'Straight', 'Straight, ace to five', '5h 4s 3c 2d Ah'],
    ['Ah Kd Qc Js Th 2d 2c', 'straight', 'Straight', 'Straight, ten to ace', 'Ah Kd Qc Js Th'],
    ['Ah 9h 7h 4h 2h Kd Kc', 'flush', 'Flush', 'Flush, ace high', 'Ah 9h 7h 4h 2h'],
    ['Kh 9h 7h 4h 3h 2h Ac', 'flush', 'Flush', 'Flush, king high', 'Kh 9h 7h 4h 3h'],
    ['Th Td Tc 4s 4h Kd Ac', 'full-house', 'Full house', 'Full house, tens full of fours', 'Th Td Tc 4s 4h'],
    ['Th Td Tc 4s 4h 4d Ac', 'full-house', 'Full house', 'Full house, tens full of fours', 'Th Td Tc 4s 4h'],
    ['Qh Qd Qc Qs 4h Ad Ac', 'quads', 'Four of a kind', 'Four of a kind, queens', 'Qh Qd Qc Qs Ad'],
    ['5h 6h 7h 8h 9h Ah Kh', 'straight-flush', 'Straight flush', 'Straight flush, five to nine', '9h 8h 7h 6h 5h'],
    ['Ah 2h 3h 4h 5h Kh Qd', 'straight-flush', 'Straight flush', 'Straight flush, ace to five', '5h 4h 3h 2h Ah'],
    ['Ts Js Qs Ks As 9s 8s', 'straight-flush', 'Royal flush', 'Royal flush', 'As Ks Qs Js Ts'],
  ])('%s', (cards, category, short, long, best) => {
    const hand = evaluate(parseCards(cards));
    expect(hand).toMatchObject({ category, short, long });
    expect(hand.best.map(cardName).join(' ')).toBe(best);
    expect(hand.score).toBe(value(cards));
  });

  it('always names five of the given cards that are worth the full score', () => {
    const rng = seededRng(5);
    for (let n = 0; n < 5_000; n++) {
      const cards = shuffle(newDeck(), rng).slice(0, 5 + (n % 3));
      const { best, score: total } = evaluate(cards);
      expect(new Set(best).size).toBe(5);
      expect(best.every((card) => cards.includes(card))).toBe(true);
      expect(score(best)).toBe(total);
    }
  });

  it('prefers the cards listed first when several would do', () => {
    expect(evaluate(parseCards('9h 2c Kd Qs Jc Td 9s')).best.map(cardName)).toContain('9h');
    expect(evaluate(parseCards('9s 2c Kd Qs Jc Td 9h')).best.map(cardName)).toContain('9s');
  });
});

describe('describeHole', () => {
  it.each([
    ['Kh Kd', 'Pocket kings'],
    ['6h 6d', 'Pocket sixes'],
    ['Ah Kh', 'Ace-king suited'],
    ['Kh Ad', 'Ace-king offsuit'],
    ['4h 9d', 'Nine-four offsuit'],
    ['3s 2s', 'Three-two suited'],
  ])('%s is %s', (cards, text) => {
    expect(describeHole(hole(cards))).toBe(text);
  });
});

describe('holding', () => {
  /** "top-pair + flush draw" */
  const told = ({ made, flushDraw, straightDraw }: Holding): string => [made, flushDraw && 'flush draw', straightDraw].filter(Boolean).join(' + ');

  it.each([
    // Pairs, relative to the board
    ['Ah Kd', 'Kc 8s 3h', 'top-pair'],
    ['Ah 8d', 'Kc 8s 3h', 'middle-pair'],
    ['Ah 3d', 'Kc 8s 3c', 'bottom-pair'],
    ['Ah 7d', 'Kc 9s 7h 2c', 'low-pair'],
    ['Ah 2d', 'Kc 9s 7h 2c', 'bottom-pair'],
    ['Qh Qd', 'Jc 8s 3h', 'overpair'],
    ['Qh Qd', 'Kc 8s 3h', 'middle-pair'],
    ['5h 5d', 'Kc 8s 3h', 'low-pair'],
    ['2h 2d', 'Kc 8s 3h', 'underpair'],
    // A pair on the board belongs to everybody
    ['Ah Kd', '9c 9s 4h', 'high-card'],
    ['Kh Jd', '9c 9s Ah', 'high-card'],
    ['Qh Qd', '9c 9s 4h', 'overpair'],
    ['Kh Jd', 'Kc 9s 9h', 'top-pair'],
    ['Ah 4d', '9c 9s 4h', 'bottom-pair'],
    ['7h 7d', '9c 9s 4h', 'middle-pair'],
    ['Ah 9d', '9c 9s 4h', 'trips'],
    ['Kh 4d', 'Kc 9s 9h 4c', 'top-pair'],
    ['Ah Qd', 'Kc Ks 9h 9c 4d', 'high-card'],
    ['Ah Ad', 'Kc Ks 9h 9c 4d', 'overpair'],
    ['Ah Kd', '7c 7s 7h', 'high-card'],
    ['Ah Kd', '7c 7s 7h 7d', 'high-card'],
    // A pocket pair that two better pairs or quads on the board have made worthless
    ['5h 5d', 'Kc Ks 9h 9c', 'high-card'],
    ['5h 5d', 'Kc Ks 9h 9c 4d', 'high-card'],
    ['5h 5d', 'Kc Ks 9h 9c Ad', 'board'],
    ['6h 6d', '7c 7s 7h 7d', 'high-card'],
    // The hole cards do not play at all
    ['Qh Jd', 'Kc Ks 9h 9c Ad', 'board'],
    ['3h 2d', 'Tc Js Qh Kc Ad', 'board'],
    ['Ah Ad', 'Kc Qc 9c 5c 3c', 'board'],
    ['Ah 2d', '7c 7s 7h 7d Ac', 'board'],
    ['Ac Ad', 'Kc Qc 9c 5c 3c', 'flush'],
    ['Ah 2d', '9c Ts Jh Qc Kd', 'straight'],
    // Better hands
    ['Ah 8d', 'Ac 8s 3h', 'two-pair'],
    ['8h 8d', 'Ac 8s 3h', 'set'],
    ['8h 8d', 'Ac 8s 3h 3c', 'full-house'],
    ['8h 8d', 'Ac 8s 8c', 'quads'],
    ['9h 8d', 'Tc Js Qh', 'straight'],
    ['9h 8h', '7h 6h 5h', 'straight-flush'],
    ['Ah Kh', 'Qh Jh Th', 'straight-flush'],
    ['Ah 2d', 'Kh Qh Jh Th 9h', 'straight-flush'],
    ['Ah 8h', '7h 6h 2h', 'flush'],
    // Draws
    ['Ah Kh', 'Qh 8h 3c', 'high-card + flush draw'],
    ['Ah Kd', 'Qh 8h 3h', 'high-card + flush draw'],
    ['Ad Kd', 'Qh 8h 3h', 'high-card'],
    ['Ad Kd', 'Qh 8h 3h 2h', 'high-card'],
    ['Jh Td', '9c 8s 2h', 'high-card + open-ended'],
    ['5h 4d', '3c 2s Kh', 'high-card + open-ended'],
    ['Ah 2d', '3c 4s Kh', 'high-card + gutshot'],
    ['Ah Kd', 'Qc Js 2h', 'high-card + gutshot'],
    ['Jh 9d', '8c 7s 5h', 'high-card + double-gutshot'],
    ['Qh Jd', 'Ac 9s 8h', 'high-card + gutshot'],
    ['Ah Kd', '9c 8s 7h 6c', 'high-card'],
    ['Kh 5d', '9c 8s 7h 6c', 'straight'],
    ['Ah Kh', 'Qh Jh 3c', 'high-card + flush draw + gutshot'],
    ['Jh Th', '9h 8h 2c', 'high-card + flush draw + open-ended'],
    ['Jh 9h', '8h 7c 5h', 'high-card + flush draw + double-gutshot'],
    ['Ah Qh', 'Qd 8h 3h', 'top-pair + flush draw'],
    ['Jh Td', 'Tc 9s 8h', 'top-pair + open-ended'],
    ['Qh 8d', '9c Ts 8h', 'bottom-pair + gutshot'],
    // On the river a missed draw is nothing
    ['Ah Kh', 'Qh 8h 3c 2d 7s', 'high-card'],
  ])('%s on %s: %s', (cards, board, text) => {
    expect(told(holding(hole(cards), parseCards(board)))).toBe(text);
  });

  it('knows the higher hole card', () => {
    expect(holding(hole('Jd Kh'), parseCards('9c 9s Ah')).high).toBe(11);
  });

  it('does not credit the hero with a draw that lies on the board', () => {
    expect(holding(hole('Kd Kc'), parseCards('5h 6h 7h 8h')).flushDraw).toBe(false);
    expect(holding(hole('Kd Kc'), parseCards('5h 6d 7s 8h')).straightDraw).toBeNull();
    expect(holding(hole('Kd 9c'), parseCards('5h 6d 7s 8h')).made).toBe('straight');
  });
});
