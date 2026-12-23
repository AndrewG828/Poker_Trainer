import { describe, expect, it } from 'vitest';
import { pace } from '@/game/pacing';
import { playHand } from '@/poker/testing';
import { viewAt } from '@/poker/view';
import { atRest, callsHero, firstScene, nextScene, type Scene } from './scene';

const PACE = pace({ speed: 'normal', motion: 'full' });
const { config, events } = playHand([20_000, 20_000, 20_000], '600 f c | x 800 c | x x | x x', { button: 0 });
const view = (cursor: number) => viewAt(config, events, cursor);
/** The scene after looking at these views one after the other. */
const scenes = (...cursors: number[]): Scene => {
  const [first, ...others] = cursors;
  return others.reduce((scene, cursor) => nextScene(scene, view(cursor), PACE), firstScene(view(first), PACE));
};

describe('scene', () => {
  it('stays the same when the view shows nothing new', () => {
    const scene = scenes(3, 4);
    expect(nextScene(scene, view(4), PACE)).toBe(scene);
  });

  it('comes to rest when there is no pace any more', () => {
    const scene = scenes(3, 4);
    expect(scene.times).not.toBeNull();
    const rested = nextScene(scene, view(4), null);
    expect(rested).toMatchObject({ id: scene.id, now: scene.now, times: null, isCut: true });
    expect(nextScene(rested, view(4), null)).toBe(rested);
  });

  it('knows whether it came to rest by itself', () => {
    const rested = atRest(scenes(3, 4), false);
    expect(rested).toMatchObject({ times: null, isCut: false });
    expect(nextScene(rested, view(4), null)).toBe(rested);
  });

  it('keeps the parts that did not change, so that nobody draws them again', () => {
    const [before, after] = [scenes(6), scenes(6, 7)];
    expect(after.now.board).not.toBe(view(7).board);
    expect(after.now.board).toEqual(before.now.board);
    expect(nextScene(after, view(8), PACE).now.board).toBe(after.now.board);
  });

  it('remembers how large a bet was, although the pot has grown since', () => {
    const flop = events.findIndex((event) => event.t === 'street') + 1;
    const [check, bet, call] = [flop + 1, flop + 2, flop + 3];
    const scene = scenes(check, bet);
    expect(scene.shares[0]).toBeCloseTo(800 / 1300);
    expect(nextScene(scene, view(call), PACE).shares[0]).toBeCloseTo(800 / 1300);
  });

  it('starts from nothing at a table with other seats', () => {
    const other = playHand([20_000, 20_000], 'c x', { button: 0 });
    expect(nextScene(scenes(3, 4), viewAt(other.config, other.events, 2), PACE).before).toBeNull();
  });

  it('calls the player when it is his turn, but not when he looks back', () => {
    expect(callsHero(scenes(2))).toBe(true); // three players: the button acts first
    expect(callsHero(scenes(2, 3))).toBe(false);
    expect(callsHero(scenes(3, 2))).toBe(false);
  });
});
