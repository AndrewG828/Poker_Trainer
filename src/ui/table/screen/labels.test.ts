import { describe, expect, it } from 'vitest';
import type { AmountUnits } from '@/poker/format';
import { playHand } from '@/poker/testing';
import { startingChoice, type Choice } from './decide';
import { dockFor, type ActDock } from './dockModel';
import { betLabel, callLabel, foldLabel, potLine, presetLabel, shortAmount, spokenQuestion } from './labels';
import { sessionWith } from './testing';

const BB: AmountUnits = { units: 'bb', bb: 200 };
const MONEY: AmountUnits = { units: 'money', bb: 200 };
const THREE = [20_000, 20_000, 20_000];
const at = (line: string, stacks: readonly number[] = THREE) => dockFor(sessionWith(playHand(stacks, line))) as ActDock;
const choose = (dock: ActDock, more: Partial<Choice> = {}): Choice => ({ ...startingChoice(dock), ...more });

const FREE = at('c c x | x x');
const FACING = at('c c x | 600 f');
const SHORT = at('c x | a', [8_200, 20_000]);

describe('the middle button', () => {
  it('says what it costs and how often it has to win', () => {
    expect(callLabel(FACING, choose(FACING), MONEY, 'beginner')).toEqual({ words: 'Call', amount: '$6', detail: ['3 bb', 'need 33%'] });
    expect(callLabel(FACING, choose(FACING), BB, 'standard')).toEqual({ words: 'Call', amount: '3', detail: ['need 33%'] });
    expect(callLabel(FACING, choose(FACING), MONEY, 'expert')).toEqual({ words: 'Call', amount: '$6' });
    expect(callLabel(FREE, choose(FREE), BB, 'standard')).toEqual({ words: 'Check' });
  });

  it('says when it takes the whole stack, to experts too', () => {
    expect(callLabel(SHORT, choose(SHORT), BB, 'standard').detail).toEqual(['All-in', 'need 49%']);
    expect(callLabel(SHORT, choose(SHORT), BB, 'expert').detail).toBe('All-in');
    expect(callLabel(SHORT, choose(SHORT, { asking: 'call' }), BB, 'standard')).toEqual({ words: 'Confirm call', detail: 'All-in 40 bb' });
  });
});

describe('the button on the right', () => {
  it('names the total and what it means', () => {
    expect(betLabel(FREE, choose(FREE), BB)).toEqual({ words: 'Bet', amount: '2.3', detail: '77% pot' });
    expect(betLabel(FACING, choose(FACING), MONEY)).toEqual({ words: 'Raise to', amount: '$19.60', detail: '76% pot' });
    const open = at('');
    expect(betLabel(open, choose(open), BB)).toEqual({ words: 'Raise to', amount: '2.5', detail: undefined });
    expect(betLabel(open, choose(open), MONEY)).toEqual({ words: 'Raise to', amount: '$5', detail: '2.5 bb' });
    const threeBet = at('500 1500 f');
    expect(betLabel(threeBet, choose(threeBet, { to: 3_400 }), BB)?.detail).toBe('2.3x');
  });

  it('asks before everything goes in', () => {
    const everything = { to: FREE.sizes!.facts.max };
    expect(betLabel(FREE, choose(FREE, everything), BB)).toEqual({ words: 'All-in', amount: '99', detail: '3300% pot' });
    expect(betLabel(FREE, choose(FREE, { ...everything, asking: 'bet' }), BB)).toEqual({ words: 'Confirm all-in', detail: '99 bb' });
    expect(betLabel(FREE, choose(FREE, { to: 1_600, asking: 'bet' }), BB)).toEqual({ words: 'Confirm', amount: '8', detail: '267% pot' });
  });

  it('is not there when nobody could call', () => {
    expect(betLabel(SHORT, choose(SHORT), BB)).toBeNull();
    expect(potLine(SHORT, BB)).toBe('Call 40 bb to win 42 bb');
    // One bet 25 bb and one called. The player has 5 bb left, so most of that is not for them.
    const shortest = at('c c x | 5000 c', [1_200, 20_000, 20_000]);
    expect(callLabel(shortest, choose(shortest), BB, 'standard').detail).toEqual(['All-in', 'need 28%']);
    expect(potLine(shortest, BB)).toBe('Call 5 bb to win 13 bb');
    expect(potLine(FREE, BB)).toBe('3 bb in the pot');
  });
});

it('the button on the left warns before a free hand is given up', () => {
  expect(foldLabel(FREE, choose(FREE))).toEqual({ words: 'Fold' });
  expect(foldLabel(FREE, choose(FREE, { asking: 'fold' })).detail).toBe('Checking is free');
});

it('a question can be heard as well', () => {
  const heard = (dock: ActDock, more: Partial<Choice>) => spokenQuestion(dock, choose(dock, more), BB);
  expect(heard(FREE, { asking: null })).toBe('');
  expect(heard(FREE, { asking: 'fold' })).toBe('Checking is free. Press again to fold.');
  expect(heard(FREE, { asking: 'bet', to: 1_600 })).toBe('Press again to bet 8 bb.');
  expect(heard(FREE, { asking: 'bet', to: FREE.sizes!.facts.max })).toBe('Press again to go all-in with 99 bb.');
  expect(heard(FACING, { asking: 'bet', to: 5_000 })).toBe('Press again to raise to 25 bb.');
  expect(heard(SHORT, { asking: 'call' })).toBe('Press again to call 40 bb all-in.');
});

it('sizes say what they come to, unless that is what they are called', () => {
  expect(presetLabel({ kind: 'pot', label: '75%', to: 460 }, BB)).toEqual({ words: '75%', detail: '2.3' });
  expect(presetLabel({ kind: 'bb', label: '2.5 bb', to: 500 }, BB)).toEqual({ words: '2.5 bb', detail: undefined });
  expect(presetLabel({ kind: 'bb', label: '2.5 bb', to: 500 }, MONEY)).toEqual({ words: '2.5 bb', detail: '$5' });
});

it('amounts in the small print stay short', () => {
  const inMoney = (cents: number) => shortAmount(cents, MONEY);
  expect([750, 4_740, 13_760, 99_960, 966_000, 1_849_950, 2_000_000].map(inMoney)).toEqual(['$7.50', '$47', '$138', '$1k', '$9.7k', '$18.5k', '$20k']);
  expect([-191, -2_458, -123_450].map(inMoney)).toEqual(['\u2212$1.91', '\u2212$25', '\u2212$1.2k']);
  expect([-2_460, 199_960, 246_920, 2_500_000].map((cents) => shortAmount(cents, BB))).toEqual(['\u221212.3', '999.8', '1,235', '12.5k']);
});
