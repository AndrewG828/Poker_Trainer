import { describe, expect, it } from 'vitest';
import { classFromName, parseCards } from '@/poker/cards';
import { callPrice, minimumDefence, missingWinnings, pureBluffFolds, stackOffPrice } from './spot';
import { hole } from './testing';
import {
  amount,
  at,
  average,
  betOfSize,
  counted,
  countedFirst,
  dominators,
  from,
  givenUp,
  handName,
  higherFlushCards,
  listed,
  madeName,
  narrowRange,
  percent,
  percentSpan,
  sizeNoun,
  withArticle,
} from './words';

const range = (...names: string[]): readonly number[] => {
  const grid = Array<number>(169).fill(0);
  for (const name of names) grid[classFromName(name)] = 1;
  return grid;
};

describe('numbers', () => {
  it('writes amounts with one decimal and keeps the unit on the same line', () => {
    expect(amount(370, 100)).toBe('3.7\u00a0bb');
    expect(amount(2000, 200)).toBe('10\u00a0bb');
    expect(amount(3, 100)).toBe('under 0.1\u00a0bb');
    expect(amount(0, 100)).toBe('0\u00a0bb');
  });

  it('writes chips to the cent and averages no finer than a tenth of a big blind', () => {
    // Blinds of $1 and $2.
    expect([amount(1337, 200, 'money'), average(1337, 200, 'money'), average(1337, 200)]).toEqual(['$13.37', '$13.40', '6.7\u00a0bb']);
    expect([amount(3, 200, 'money'), average(3, 200, 'money'), average(3, 200)]).toEqual(['$0.03', 'under $0.20', 'under 0.1\u00a0bb']);
    expect([average(0, 200, 'money'), average(-1337, 200)]).toEqual(['$0', '\u22126.7\u00a0bb']);
    // Whole cents first, as in the verdict: 64.96 is 65 and that is 0.7.
    expect(average(64.96, 100)).toBe(average(65, 100));
  });

  it('writes whole percents, and never certainty where there is none', () => {
    expect([0.254, 0.255, 1, 0, 0.003, 0.998].map(percent)).toEqual(['25%', '26%', '100%', '0%', 'under 1%', 'over 99%']);
  });

  it('writes a span with one unit', () => {
    expect([percentSpan([0.35, 0.5]), percentSpan([0, 0.15])]).toEqual(['35 to 50%', '0 to 15%']);
  });

  it('says that an error costs at least so much where chance could explain the rest', () => {
    expect(givenUp({ loss: 370 }, 100)).toBe('about 3.7\u00a0bb');
    expect(givenUp({ loss: 370, unsure: true }, 100)).toBe('at least 3.7\u00a0bb');
  });

  it('counts in words up to twelve', () => {
    expect([counted(1, 'player'), counted(3, 'player'), counted(15, 'card')]).toEqual(['one player', 'three players', '15 cards']);
    expect([countedFirst(12, 'card'), countedFirst(15, 'card')]).toEqual(['twelve cards', 'as many as 15 cards']);
  });

  it('knows the article of a number read aloud', () => {
    expect(['80%', '11%', '18%', '110%', '8%', '20%', 'one-third-pot', 'ace', 'half-pot'].map(withArticle)).toEqual([
      'an 80%',
      'an 11%',
      'an 18%',
      'a 110%',
      'an 8%',
      'a 20%',
      'a one-third-pot',
      'an ace',
      'a half-pot',
    ]);
  });
});

describe('seats and lists', () => {
  it('names seats', () => {
    expect([at('BTN'), from('SB'), at('UTG'), from('UTG'), from('+1')]).toEqual([
      'on the button',
      'from the small blind',
      'under the gun',
      'under the gun',
      'from the UTG+1 seat',
    ]);
  });

  it('joins lists', () => {
    expect([listed([]), listed(['AK']), listed(['AK', 'KQ']), listed(['AK', 'KQ', 'AJ'])]).toEqual(['', 'AK', 'AK and KQ', 'AK, KQ and AJ']);
  });
});

describe('hands', () => {
  it('names starting hands', () => {
    expect(['KhKd', 'As5s', '5hAd', '6s6h'].map((cards) => handName(hole(cards)))).toEqual([
      'pocket kings',
      'ace-five suited',
      'ace-five offsuit',
      'pocket sixes',
    ]);
  });

  it.each([
    ['AsQd', 'Qh8c5d', 'top pair'],
    ['8s8h', 'Qh8c5d', 'a set'],
    ['QsJs', 'QhQc5d', 'trips'],
    ['AsKs', 'Qs8s5d', 'a flush draw'],
    ['JsTd', 'Qh9c2d', 'a straight draw'],
    ['JsTd', 'Qh8c2d', 'a gutshot'],
    ['AsKd', 'Qh8c5d', 'ace high'],
    ['2s2d', 'Qh8c5d', 'a small pocket pair'],
    ['KsKd', 'Qh8c5d', 'an overpair'],
    ['AsKd', '', 'ace-king offsuit'],
    // Everybody has this straight, and "ace high" would be the wrong name for it.
    ['AsAd', '9h8c7dJsTd', 'only the board'],
    ['AsKd', '9h8c7dJs2d', 'ace high'],
  ])('calls %s on %s %s', (cards, board, name) => {
    expect(madeName(hole(cards), parseCards(board))).toBe(name);
  });

  it('counts the higher cards of a flush draw that are still out', () => {
    expect(higherFlushCards(hole('7h6h'), parseCards('Kh9h3cQd'))).toEqual({ cards: 5, suit: 'hearts' });
    expect(higherFlushCards(hole('Ah6h'), parseCards('Kh9h3cQd'))).toEqual({ cards: 0, suit: 'hearts' });
    expect(higherFlushCards(hole('7h6d'), parseCards('Kh9h3cQd'))).toBeNull();
  });

  it('finds the hands with the same card and a better kicker', () => {
    expect(dominators(hole('KsJd'), range('AKo', 'KQs', 'KQo', 'AJo', 'KTo', 'QTs', 'AQo', 'JJ'))).toEqual(['KQ', 'AK', 'AJ']);
    expect(dominators(hole('8s8d'), range('AKo'))).toEqual([]);
    // One suited hand alone is not enough to speak of the range.
    expect(dominators(hole('KsJd'), range('AKs'))).toEqual([]);
  });

  it('describes a range in words only where the words fit', () => {
    expect(narrowRange(range('AA', 'KK', 'QQ', 'AKs', 'AKo'))).toBe('queens or better and AK');
    expect(narrowRange(range('AA'))).toBe('aces');
    expect(narrowRange(range('AA', 'KK', '76s', '65s', '54s', 'A5s'))).toBeNull();
    expect(narrowRange(Array<number>(169).fill(1))).toBeNull();
  });
});

describe('sizes', () => {
  it('uses the name of a size when it is close to one', () => {
    expect([0.33, 0.5, 0.66, 1.02, 1.5].map(betOfSize)).toEqual([
      'a one-third-pot bet',
      'a half-pot bet',
      'a two-thirds-pot bet',
      'a pot-sized bet',
      'a one-and-a-half-pot bet',
    ]);
    expect([0.33, 0.5].map(sizeNoun)).toEqual(['a third of the pot', 'half the pot']);
  });

  it('rounds the others the way players do', () => {
    expect([0.42, 0.81, 1.26, 1.13, 3.47, 0.02].map(betOfSize)).toEqual([
      'a 40%-pot bet',
      'an 80%-pot bet',
      'a 125%-pot bet',
      'a 115%-pot bet',
      'a bet of 3.5 times the pot',
      'a tiny bet',
    ]);
    expect([0.42, 1.26, 3.47, 4.02, 2.05, 0.02].map(sizeNoun)).toEqual([
      '40% of the pot',
      '125% of the pot',
      '3.5 times the pot',
      '4 times the pot',
      'twice the pot',
      'a tiny part of the pot',
    ]);
  });
});

describe('prices that follow from sizes', () => {
  it('knows the textbook numbers', () => {
    expect(pureBluffFolds(1)).toBeCloseTo(0.5, 10);
    expect(callPrice(0.5)).toBeCloseTo(0.25, 10);
    expect(minimumDefence(0.5)).toBeCloseTo(2 / 3, 10);
  });

  it('counts only what can still go in when it is about the whole stack', () => {
    // One pot behind and nobody has bet: one to win two.
    expect(stackOffPrice({ pot: 10, effective: 10, toCall: 0 })).toBeCloseTo(1 / 3, 10);
    // The same stacks after a bet of half the pot: still 10 into a final pot of 30.
    expect(stackOffPrice({ pot: 15, effective: 10, toCall: 5 })).toBeCloseTo(1 / 3, 10);
    // After betting 5 and being put all-in for 5 more, only those 5 are at stake.
    expect(stackOffPrice({ pot: 25, effective: 5, toCall: 5 })).toBeCloseTo(5 / 30, 10);
  });

  it('shares the defence between several players', () => {
    // Two players who each fold 58% leave a half-pot bluff exactly its break-even third.
    expect((1 - minimumDefence(0.5, 2)) ** 2).toBeCloseTo(1 / 3, 10);
  });

  it('says what a draw has to win later', () => {
    // 20% to hit, 10 to call into 30: four misses cost 40, one hit wins 30.
    expect(missingWinnings(0.2, 10, 30)).toBeCloseTo(10, 10);
    expect(missingWinnings(0, 10, 30)).toBe(Infinity);
  });
});
