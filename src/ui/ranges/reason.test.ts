import { describe, expect, it } from 'vitest';
import { createMockBrain } from '@/brain/mock';
import type { ChartNode } from '@/brain/types';
import { classFromName } from '@/poker/cards';
import { createBook, follow } from './book';
import { lastOf } from './line';
import { reasonFor } from './reason';
import { afterRaise, chartOf, type HandPlan } from './testing';

const FOLD: HandPlan = { mix: [1, 0, 0], ev: [0, -0.6, -1.4] };
const CALL: HandPlan = { mix: [0, 1, 0], ev: [0, 0.8, 0.3] };
const RAISE: HandPlan = { mix: [0, 0, 1], ev: [0, 1.2, 2.5] };
const [fold, call, raise] = [0, 1, 2];

/** Offsuit kings: KQo raises, KJo and KTo call, everything below folds. */
const kings = chartOf('fcr', { KQo: RAISE, KJo: CALL, KTo: CALL, K9o: FOLD, K8o: FOLD, K7o: { mix: [1, 0, 0], ev: [0, 0.01, -0.2] }, K6o: { mix: [1, 0, 0], ev: [0, -0.02, -0.2] } });
/** Numbers and their units never part at the end of a line. Here they may. */
const plain = (text: string) => text.replaceAll('\u00a0', ' ');
const explain = (node: ChartNode, hand: number, ...rest: [best?: number, instead?: number]) => plain(reasonFor(afterRaise(node), hand, ...rest));
const because = (hand: string, ...rest: [best?: number, instead?: number]) => explain(kings, classFromName(hand), ...rest);

describe('reasonFor', () => {
  it('says what the better play is worth, and where the border runs', () => {
    expect(because('KTo')).toBe('Calling earns about 0.5 bb more than raising. It is the weakest offsuit king worth playing here.');
    expect(because('KJo', call, fold)).toBe('Calling earns about 0.8 bb more than folding. KTo is the weakest offsuit king worth playing here.');
    expect(because('K8o', fold, raise)).toBe('Raising would lose about 1.4 bb. KTo is the weakest offsuit king worth playing here.');
    expect(because('K7o', fold, call)).toBe('Calling would gain almost nothing. KTo is the weakest offsuit king worth playing here.');
    expect(because('K6o', fold, call)).toBe('Calling would gain nothing. KTo is the weakest offsuit king worth playing here.');
  });

  it('talks about raising when that is the question', () => {
    expect(because('KJo', call, raise)).toBe('Calling earns about 0.5 bb more than raising. KQo is the only offsuit king that usually raises here.');
  });

  it('says when another play would have been as good, although it is not part of the mix', () => {
    const node = chartOf('fcr', { KQo: { mix: [0, 1, 0], ev: [0, 0.82, 0.8] } });
    expect(explain(node, classFromName('KQo'), call, raise)).toBe('Calling and raising are worth about the same.');
  });

  it('does not hold a small gap against a play that the drill let pass', () => {
    const node = chartOf('fcr', { KQo: { mix: [0, 1, 0], ev: [0, 0.2, -1] } });
    const text = (isForgiven: boolean) => plain(reasonFor(afterRaise(node), classFromName('KQo'), call, fold, isForgiven));
    expect(text(true)).toBe('Calling looks about 0.2 bb better than folding, but the two are too close to tell apart.');
    expect(text(false)).toContain('Calling earns about 0.2 bb more than folding.');
  });

  it('explains a mix by how close its parts are', () => {
    const mixed = (callEv: number, mix: readonly number[] = [0.4, 0.6, 0]) => {
      const node = chartOf('fcr', { KQo: RAISE, KJo: { mix, ev: [0, callEv, -1] } });
      return explain(node, classFromName('KJo'));
    };
    expect(mixed(0.02)).toContain('Calling and folding are worth about the same, so balanced play does both.');
    expect(mixed(0.12)).toContain('Calling earns only about 0.1 bb more than folding, so balanced play does both.');
    expect(mixed(-0.12)).toContain('Calling loses only about 0.1 bb, so balanced play does both.');
    // A rough chart: the numbers do not fit the mix, so nothing is made of them.
    expect(mixed(1.5)).toBe('Balanced play calls with it 60% of the time. Its EV numbers are only rough estimates here.');
  });

  it('never calls a hand unplayable that is played now and then', () => {
    const node = chartOf('fcr', { KQo: { mix: [0.7, 0.3, 0], ev: [0, 0, -1] } });
    expect(explain(node, classFromName('KQo'))).toBe('Folding and calling are worth about the same, so balanced play does both. It is the only offsuit king worth playing here.');
    expect(explain(node, classFromName('Q2o'), fold, call)).toBe('Calling would lose about 1 bb. No offsuit queen is worth playing here.');
  });

  it('does not call a hand worth playing when it loses by it', () => {
    // A rough chart still plays the weak ones now and then.
    const node = chartOf('fcr', { AA: RAISE, KK: CALL, QQ: { mix: [0.8, 0.2, 0], ev: [0, -1.6, -2] } });
    expect(explain(node, classFromName('KK'))).toContain('It is the weakest pair worth playing here.');
  });

  it('draws no border through a range with holes, or past a hand whose numbers contradict each other', () => {
    const holes = chartOf('fcr', { A5s: CALL, A4s: CALL });
    expect(explain(holes, classFromName('A5s'))).not.toContain('weakest');
    const playedAtALoss = chartOf('fcr', { AA: RAISE, KK: CALL, QQ: { mix: [0.3, 0.7, 0], ev: [0, -1.6, -2] } });
    expect(explain(playedAtALoss, classFromName('KK'))).toBe('Calling earns about 0.5 bb more than raising.');
    const foldedAtALoss = chartOf('fcr', { AA: RAISE, KK: CALL, QQ: { mix: [1, 0, 0], ev: [0, 1.6, -2] } });
    expect(explain(foldedAtALoss, classFromName('KK'))).toBe('Calling earns about 0.5 bb more than raising.');
  });

  it('says nothing about hands that were folded before', () => {
    const node = chartOf('fcr', { KQo: RAISE, KJo: { ...FOLD, reach: 0 }, KTo: { ...FOLD, reach: 0 } });
    expect(explain(node, classFromName('KQo'))).not.toMatch(/Every|No offsuit/);
  });

  it('has something short to say about every hand of a real chart', async () => {
    const book = createBook(createMockBrain({ delay: 0 }));
    for (const line of ['', 'ffff', 'ffr', 'fffrfr']) {
      const trail = await follow(book, { players: 6, depth: 100 }, line);
      expect(lastOf(trail).line).toBe(line);
      lastOf(trail).reach.forEach((reach, hand) => {
        if (reach === 0) return;
        const text = plain(reasonFor(trail, hand));
        expect(text).toMatch(/^[A-Z0-9].*\.$/);
        expect(text).not.toMatch(/NaN|undefined|Infinity/);
        expect(text.length).toBeLessThan(150);
      });
    }
  });
});
