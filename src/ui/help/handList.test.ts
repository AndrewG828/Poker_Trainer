import { expect, it } from 'vitest';
import { rankOf } from '@/poker/cards';
import { evaluate, score } from '@/poker/evaluator';
import { RANKINGS } from './handList';

it('shows a hand of each kind, and every hand beats the next one', () => {
  expect(RANKINGS).toHaveLength(10);
  const scores = RANKINGS.map(({ cards }) => score(cards));
  expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  expect(new Set(scores).size).toBe(10);
});

it('names every hand as the app does at the table', () => {
  for (const { name, cards } of RANKINGS) expect(evaluate(cards).short).toBe(name);
});

it('puts the cards that make the hand first', () => {
  for (const { name, cards, counts } of RANKINGS) {
    const rest = cards.slice(counts);
    // What is left over neither pairs up nor belongs to the hand.
    expect(new Set([...rest, ...cards.slice(0, counts)].map(rankOf)).size, name).toBe(new Set(cards.slice(0, counts).map(rankOf)).size + rest.length);
  }
});
