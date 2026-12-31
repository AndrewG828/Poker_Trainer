import { describe, expect, it } from 'vitest';
import { playHand } from '@/poker/testing';
import { handText } from './handText';

const TIME = new Date(2026, 11, 1, 9, 5, 7).getTime();
const lines = (text: string): readonly string[] => text.split('\n');

describe('handText', () => {
  it('tells a hand from the blinds to the last fold', () => {
    const hand = playHand([20_000, 20_050, 1_234_550], '500 f c | x 600 f', { holes: ['Ah Kd'], board: 'As 7d 2c' });
    expect(lines(handText(hand, TIME))).toEqual([
      "Poker Trainer Hand #1: Hold'em No Limit ($1/$2) - 2026/12/01 09:05:07",
      "Table 'Poker Trainer' 3-max Seat #1 is the button",
      'Seat 1: Hero ($200 in chips)',
      'Seat 2: Bot 1 ($200.50 in chips)',
      'Seat 3: Bot 2 ($12345.50 in chips)',
      'Bot 1: posts small blind $1',
      'Bot 2: posts big blind $2',
      '*** HOLE CARDS ***',
      'Dealt to Hero [Ah Kd]',
      'Hero: raises $3 to $5',
      'Bot 1: folds',
      'Bot 2: calls $3',
      '*** FLOP *** [As 7d 2c]',
      'Bot 2: checks',
      'Hero: bets $6',
      'Bot 2: folds',
      'Uncalled bet ($6) returned to Hero',
      'Hero collected $11 from pot',
      '*** SUMMARY ***',
      'Total pot $11 | Rake $0',
      'Board [As 7d 2c]',
      'Seat 1: Hero (button) collected ($11)',
      'Seat 2: Bot 1 (small blind) folded before Flop',
      'Seat 3: Bot 2 (big blind) folded on the Flop',
    ]);
  });

  it('shows the hands after the last card, with side pots before the main pot', () => {
    const hand = playHand([20_000, 5_000, 10_000], 'a c c', { holes: ['Ah Kd', 'Qs Qc', '7h 7c'], board: 'As 7d 2c Qd 3h' });
    const text = lines(handText(hand, TIME));
    expect(text.slice(text.indexOf('Dealt to Hero [Ah Kd]') + 1)).toEqual([
      'Hero: raises $98 to $100',
      'Bot 1: calls $49 and is all-in',
      'Bot 2: calls $98 and is all-in',
      '*** FLOP *** [As 7d 2c]',
      '*** TURN *** [As 7d 2c] [Qd]',
      '*** RIVER *** [As 7d 2c Qd] [3h]',
      '*** SHOW DOWN ***',
      'Hero: shows [Ah Kd] (pair of aces)',
      'Bot 1: shows [Qs Qc] (three of a kind, queens)',
      'Bot 2: shows [7h 7c] (three of a kind, sevens)',
      'Bot 2 collected $100 from side pot',
      'Bot 1 collected $150 from main pot',
      '*** SUMMARY ***',
      'Total pot $250 | Rake $0',
      'Board [As 7d 2c Qd 3h]',
      'Seat 1: Hero (button) showed [Ah Kd] and lost with pair of aces',
      'Seat 2: Bot 1 (small blind) showed [Qs Qc] and won ($150) with three of a kind, queens',
      'Seat 3: Bot 2 (big blind) showed [7h 7c] and won ($100) with three of a kind, sevens',
    ]);
  });

  it('gives the button the small blind with two players, and both a share of a split pot', () => {
    const hand = playHand([20_000, 20_000], '500 c | x x | 700 c | x x', { holes: ['Ah Kd', 'As Kc'], board: '9s 7d 2c Qd 3h' });
    const text = lines(handText(hand, TIME));
    expect(text).toContain('Hero: posts small blind $1');
    expect(text).toContain('Bot 1 collected $12 from pot');
    expect(text).toContain('Hero collected $12 from pot');
    expect(text).toContain('Seat 1: Hero (button) (small blind) showed [Ah Kd] and won ($12) with ace high');
  });

  it('names no card that was never shown or never came', () => {
    const hand = playHand([20_000, 20_000, 20_000], '500 f c | x 600 f', { holes: ['Ah Kd', 'Qs Qc', '7h 7c'], board: 'As 7d 2c Jd 3h' });
    const text = handText({ ...hand, config: { ...hand.config, hidden: [1, 2] } }, TIME);
    expect([...new Set(text.match(/\b[2-9TJQKA][shdc]\b/g))]).toEqual(['Ah', 'Kd', 'As', '7d', '2c']);
  });

  it('numbers several side pots like the main pot is the last one', () => {
    const hand = playHand([20_000, 2_000, 5_000, 20_000], '20000 c c c', { holes: ['2h 7d', 'As Ac', 'Ks Kc', 'Qs Qc'], board: '9s 8d 3c Jd 4h' });
    expect(lines(handText(hand, TIME)).filter((line) => line.includes('collected'))).toEqual([
      'Bot 3 collected $300 from side pot-2',
      'Bot 2 collected $90 from side pot-1',
      'Bot 1 collected $80 from main pot',
    ]);
  });
});
