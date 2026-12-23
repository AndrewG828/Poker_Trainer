import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createMockBrain } from '@/brain/mock';
import type { ChartNode } from '@/brain/types';
import { className, classOf, type Rng, seededRng } from '@/poker/cards';
import { createBook } from '../book';
import { lastOf, raisesIn, waitingAfter } from '../line';
import { chartOf, SHORT_STACKS } from '../testing';
import { type Deal, dealNext, pickWeighted } from './deal';
import { type DrillLog, type Focus, NEW_LOG, record } from './log';
import { kindOf } from './spots';

const mock = createBook(createMockBrain({ delay: 0 }));
const logFor = (players: number, depth: number, focus: Focus): DrillLog => ({ ...NEW_LOG, setup: { players, depth }, focus });

/** Deals in a row, every one of them answered correctly. */
async function dealMany(count: number, log: DrillLog, rng: Rng, book = mock): Promise<{ deals: readonly Deal[]; log: DrillLog }> {
  const deals: Deal[] = [];
  let now = log;
  for (let i = 0; i < count; i++) {
    const deal = await dealNext(book, now, deals, rng);
    if (!deal) throw new Error('Nothing to deal');
    deals.push(deal);
    now = record(now, deal, true);
  }
  return { deals, log: now };
}

describe('pickWeighted', () => {
  it('follows the weights and never takes what has none', async () => {
    await fc.assert(
      fc.property(fc.array(fc.oneof(fc.constant(0), fc.double({ min: 0.001, max: 50, noNaN: true })), { maxLength: 12 }), fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), (weights, unit) => {
        const picked = pickWeighted(weights, { unit: () => unit, below: () => 0 });
        if (weights.every((weight) => weight === 0)) expect(picked).toBe(-1);
        else expect(weights[picked]).toBeGreaterThan(0);
      }),
    );
  });

  it('comes up as often as the weights say', () => {
    const rng = seededRng(3);
    const counts = [0, 0, 0];
    for (let i = 0; i < 6000; i++) counts[pickWeighted([1, 0, 3], rng)]++;
    expect(counts[1]).toBe(0);
    expect(counts[2] / 6000).toBeCloseTo(0.75, 1);
  });
});

describe('dealNext', () => {
  it('deals situations of the chosen kind, with hands that can be there', async () => {
    const rng = seededRng(11);
    for (const [players, depth, focus] of [[6, 100, 'first'], [8, 100, 'raise'], [6, 20, 'reraise'], [2, 50, 'reraise'], [3, 200, 'blinds'], [2, 100, 'all']] as const) {
      const { deals } = await dealMany(12, logFor(players, depth, focus), rng);
      for (const { line, hand, cards, trail, again } of deals) {
        const node = lastOf(trail);
        expect(node.line).toBe(line);
        expect(node.reach[hand]).toBeGreaterThan(0);
        expect(classOf(...cards)).toBe(hand);
        expect(cards[0]).toBeGreaterThan(cards[1]);
        expect(waitingAfter(players, line)?.[0]).toBe(node.position);
        if (focus !== 'all') expect(kindOf(players, line)).toBe(focus);
        expect(again).toBe(false);
      }
    }
  });

  it('hardly ever asks what everybody knows, and does not repeat itself', async () => {
    const { deals } = await dealMany(150, logFor(6, 100, 'all'), seededRng(5));
    const names = deals.map(({ hand }) => className(hand));
    expect(names.filter((name) => ['72o', '82o', '32o', '42o'].includes(name)).length).toBeLessThan(4);
    names.forEach((name, i) => expect(names.slice(Math.max(0, i - 3), i)).not.toContain(name));
    // Everything comes up: early and late, with and without a raise before.
    expect(new Set(deals.map(({ line }) => raisesIn(line)))).toEqual(new Set([0, 1, 2, 3]));
    expect(new Set(deals.map(({ line, players }) => kindOf(players, line))).size).toBe(4);
  });

  it('brings a mistake back, but never two in a row', async () => {
    const rng = seededRng(8);
    const { deals } = await dealMany(2, logFor(6, 100, 'raise'), rng);
    let log = record(record(logFor(6, 100, 'raise'), deals[0], false), deals[1], false);
    const seen: Deal[] = [...deals];
    const next = async () => {
      const deal = await dealNext(mock, log, seen, rng);
      if (!deal) throw new Error('Nothing to deal');
      seen.push(deal);
      log = record(log, deal, true);
      return deal;
    };
    const [a, b, c, d, e] = [await next(), await next(), await next(), await next(), await next()];
    expect([a, b, c, d, e].map(({ again }) => again)).toEqual([false, false, true, false, true]);
    expect(c).toMatchObject({ line: deals[0].line, hand: deals[0].hand });
    expect(e).toMatchObject({ line: deals[1].line, hand: deals[1].hand });
  });

  it('asks more often about what goes wrong', async () => {
    let log = logFor(6, 100, 'all');
    const raise = { players: 6, depth: 100, line: 'ffr' };
    const first = { players: 6, depth: 100, line: 'ff' };
    for (let i = 0; i < 30; i++) log = record(record(log, { ...raise, hand: i }, false), { ...first, hand: i }, true);
    const rng = seededRng(21);
    const kinds: string[] = [];
    // Without the old mistakes, which would come back as well.
    for (let i = 0; i < 160; i++) {
      const deal = await dealNext(mock, { ...log, lapses: [] }, [], rng);
      if (deal) kinds.push(kindOf(6, deal.line));
    }
    const count = (kind: string) => kinds.filter((other) => other === kind).length;
    expect(count('raise')).toBeGreaterThan(1.6 * count('first'));
  });

  it('goes on dealing where only one chart is left, and only a few hands get there', async () => {
    const { deals } = await dealMany(40, logFor(2, 12, 'reraise'), seededRng(2), createBook(SHORT_STACKS));
    expect(new Set(deals.map(({ line }) => line))).toEqual(new Set(['ra']));
    expect(new Set(deals.map(({ hand }) => hand)).size).toBe(13);
    deals.forEach(({ hand }, i) => expect(deals.slice(Math.max(0, i - 3), i).map((deal) => deal.hand)).not.toContain(hand));
  });

  it('has nothing to deal without charts, or with none that make sense', async () => {
    const first = createBook({
      chart: async (_, __, line) => {
        if (line !== '') throw new Error('There is no chart for the line.');
        return chartOf('fr', {}, { line, position: 'LJ' });
      },
    });
    expect(await dealNext(first, logFor(6, 100, 'raise'), [], seededRng(1))).toBeNull();

    // Calls half of the time with every hand, and loses 9 bb with it.
    const rough = (line: string, position: ChartNode['position']) => {
      const node = chartOf('fcr', {}, { line, position });
      const half = node.reach.map(() => 0.5);
      return { ...node, freq: [half, half, node.reach.map(() => 0)], ev: [node.ev[0], node.reach.map(() => -9), node.ev[2]] };
    };
    const useless = createBook({ chart: async (_, __, line) => rough(line, 'CO') });
    expect(await dealNext(useless, logFor(6, 100, 'first'), [], seededRng(1))).toBeNull();
  });
});
