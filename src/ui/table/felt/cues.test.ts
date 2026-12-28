import { describe, expect, it } from 'vitest';
import { pace } from '@/game/pacing';
import { playHand } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import { viewAt } from '@/poker/view';
import { cuesOf, type Cue } from './cues';
import { layout } from './layout';
import { firstScene, nextScene } from './scene';

const PACE = pace({ speed: 'normal', motion: 'full' });
const HAND = playHand([20_000, 20_000, 20_000], 'f 600 c | x 800 c | x x | x 5000 f', { button: 0 });

const between = ({ config, events }: HandState, from: number | null, to: number, p: typeof PACE | null = PACE): readonly Cue[] => {
  const now = viewAt(config, events, to);
  const scene = from === null ? firstScene(now, p) : nextScene(firstScene(viewAt(config, events, from), null), now, p);
  return cuesOf(scene, layout(config.seats.length, 390, 500));
};
const names = (cues: readonly Cue[]): string[] => cues.map(({ name }) => name);
/** Number of the event of this kind, counted from 1. */
const event = (kind: string, nth = 1): number => HAND.events.flatMap((e, i) => ((e.t === 'action' ? e.action.kind : e.t) === kind ? [i + 1] : []))[nth - 1];

describe('sounds', () => {
  it('deals one card after the other, from side to side, and turns the player’s cards', () => {
    const cues = between(HAND, null, 2);
    const dealt = cues.filter(({ name }) => name === 'deal');
    expect(dealt).toHaveLength(6);
    expect(new Set(dealt.map(({ delay }) => delay)).size).toBe(6);
    expect(Math.min(...dealt.map(({ pan }) => pan))).toBeLessThan(-0.2);
    expect(Math.max(...dealt.map(({ pan }) => pan))).toBeGreaterThan(0.2);
    expect(names(cues)).toEqual(expect.arrayContaining(['chips', 'flip']));
  });

  it('gives every action its own sound', () => {
    expect(names(between(HAND, event('fold') - 1, event('fold')))).toEqual(['fold']);
    expect(names(between(HAND, event('raise') - 1, event('raise')))).toEqual(['chips']);
    expect(names(between(HAND, event('check') - 1, event('check')))).toEqual(['check']);
    expect(names(between(HAND, event('street') - 1, event('street')))).toEqual(['pot', 'deal', 'flip', 'flip', 'flip']);
    expect(names(between(HAND, event('award') - 1, event('award')))).toEqual(['pot', 'chips']);
  });

  it('knows an all-in from any other bet', () => {
    const state = playHand([20_000, 20_000], 'a c', { button: 1 });
    expect(names(between(state, 2, 3))).toEqual(['allIn']);
  });

  it('is silent without a pace, after a jump and on the way back', () => {
    const check = event('check');
    expect(between(HAND, check - 1, check, null)).toEqual([]);
    expect(between(HAND, check - 2, check)).toEqual([]);
    expect(between(HAND, 4, 2)).toEqual([]);
  });

  it('is silent when practice gives way to the real hand, which had one event more', () => {
    const [practice, real] = ['1000 f', 'x x'].map((river) => playHand([20_000, 20_000], `c x | x x | x x | ${river}`, { button: 0 }));
    const [before, now] = [practice, real].map(({ config, events }) => viewAt(config, events, events.length));
    expect(now.cursor).toBe(before.cursor + 1);
    expect(cuesOf(nextScene(firstScene(before, null), now, PACE), layout(2, 390, 500))).toEqual([]);
  });

  it('never starts a sound after everything has come to rest', () => {
    for (let cursor = 3; cursor <= HAND.events.length; cursor++) {
      const scene = nextScene(firstScene(viewAt(HAND.config, HAND.events, cursor - 1), null), viewAt(HAND.config, HAND.events, cursor), PACE);
      for (const { delay } of cuesOf(scene, layout(3, 390, 500))) expect(delay).toBeLessThanOrEqual(scene.times!.end);
    }
  });
});
