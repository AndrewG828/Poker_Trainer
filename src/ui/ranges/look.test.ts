import { expect, it } from 'vitest';
import { classFromName } from '@/poker/cards';
import { formatMix } from '@/poker/percents';
import { lookOf, percentsOf } from './look';
import { chartOf } from './testing';

it('the shares of a hand make 100% together, and are the same numbers as in the bars', () => {
  const third = 1 / 3;
  const hand = classFromName('KQo');
  const node = chartOf('fcr', { KQo: { mix: [third, third, third], ev: [0, 0, 0] } });
  // In the order of the chart: fold, call, raise.
  expect(percentsOf(node, hand)).toEqual(['33%', '33%', '34%']);
  // The bars are drawn from the raise on, and round by themselves.
  const { freq, source } = lookOf(node).range;
  expect(source.map((action) => percentsOf(node, hand)[action])).toEqual(formatMix(freq.map((row) => row[hand])));
});
