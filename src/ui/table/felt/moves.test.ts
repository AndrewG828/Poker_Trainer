import { describe, expect, it } from 'vitest';
import { pace, type Pace } from '@/game/pacing';
import { seededRng } from '@/poker/cards';
import { playHand, randomHand } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import { viewAt } from '@/poker/view';
import { tableFormats } from './amounts';
import { chipsFor, THICKNESS } from './chipStack';
import { layout } from './layout';
import type { Motion } from './motion';
import { betMoves, buttonMove, potMoves, seatMoves, winnings, type Drawing } from './moves';
import { betPile, potPile } from './parts';
import { firstScene, nextScene, type Scene } from './scene';
import { textSizes } from './text';

const FULL = pace({ speed: 'normal', motion: 'full' });
const STILL = pace({ speed: 'normal', motion: 'reduced' });

function drawing(players: number): Drawing {
  const table = layout(players, 390, 500);
  return { table, text: textSizes(table), formats: tableFormats({ units: 'bb', bb: 200 }) };
}

/** One scene for every event of a hand, as they follow each other at the table. */
function* scenesOf({ config, events }: HandState, p: Pace, from: Scene | null = null): Generator<Scene> {
  let scene = from;
  for (let cursor = 2; cursor <= events.length; cursor++) {
    const view = viewAt(config, events, cursor);
    scene = scene ? nextScene(scene, view, p) : firstScene(view, p);
    yield scene;
  }
}

interface Moving {
  readonly motions: readonly Motion[];
  readonly counts: readonly { readonly at: number; readonly ms: number }[];
}

function everythingIn(scene: Scene, draw: Drawing): Moving {
  const seats = scene.now.seats.map(({ seat }) => seatMoves(scene, draw, seat));
  const pot = potMoves(scene, draw);
  const piles = [...scene.now.seats.map(({ seat }) => betMoves(scene, draw, seat)), pot].filter((move) => move !== null);
  const motions = [
    ...seats.flatMap(({ cards, thrown }) => [...cards, ...(thrown ?? [])]),
    ...piles.flatMap((move) => [...move.piles.map(({ motion }) => motion), move.label]),
    ...winnings(scene, draw).map(({ motion }) => motion),
    buttonMove(scene, draw),
    pot?.shift ?? null,
  ];
  return {
    motions: motions.filter((motion) => motion !== null),
    counts: [...seats.map(({ stack }) => stack), ...seats.flatMap(({ turn }) => turn ?? []), ...piles.map(({ counting }) => counting)].filter((stage) => stage !== null),
  };
}

const endOf = ({ timing }: Motion): number => Number(timing.delay ?? 0) + Number(timing.duration);

describe('movements', () => {
  it.each([['full', FULL], ['reduced', STILL]] as const)('are all over when the timeline says so: %s motion', (_, p) => {
    let last: Scene | null = null;
    for (let i = 0; i < 60; i++) {
      const state = randomHand(seededRng(i)).at(-1)!;
      const draw = drawing(state.config.seats.length);
      for (const scene of scenesOf({ ...state, config: { ...state.config, id: `hand ${i}` } }, p, last)) {
        const { motions, counts } = everythingIn(scene, draw);
        const end = scene.times!.end + 0.001;
        for (const motion of motions) expect(endOf(motion)).toBeLessThanOrEqual(end);
        for (const { at, ms } of counts) expect(at + ms).toBeLessThanOrEqual(end);
        last = scene;
      }
    }
  });

  it('only change transform and opacity, and with reduced motion only opacity', () => {
    for (let i = 0; i < 30; i++) {
      const state = randomHand(seededRng(i)).at(-1)!;
      const draw = drawing(state.config.seats.length);
      for (const [p, allowed] of [[FULL, ['transform', 'opacity', 'offset', 'easing']], [STILL, ['opacity', 'offset', 'easing']]] as const) {
        for (const scene of scenesOf(state, p)) {
          const { motions } = everythingIn(scene, draw);
          for (const { frames } of motions) for (const frame of frames) expect(allowed).toEqual(expect.arrayContaining(Object.keys(frame)));
        }
      }
    }
  });

  it('leave seats alone in which nothing happens: they get the same object again and again', () => {
    const state = playHand([20_000, 20_000, 20_000, 20_000], '600 f f c | x 800 c', { button: 1 });
    const scenes = [...scenesOf(state, FULL)];
    const draw = drawing(4);
    const fold = scenes.find(({ times }) => times?.fold)!;
    const [quiet, thrown] = [2, fold.now.seats.findIndex(({ folded }) => folded)];
    expect(seatMoves(fold, draw, quiet)).toBe(seatMoves({ ...fold, times: null }, draw, 0));
    expect(seatMoves(fold, draw, thrown).thrown).toHaveLength(2);
  });

  it('bring a whole pot to its winners', () => {
    const state = playHand([20_000, 20_000, 20_000], '600 f c | x x | x x | x x', { button: 0, holes: ['7c 2d', undefined, '7h 2s'], board: 'Ad Kh Qc 9s 8h' });
    const award = [...scenesOf(state, FULL)].find(({ times }) => times?.award)!;
    const stacks = winnings(award, drawing(3));
    expect(award.now.winners).toHaveLength(2);
    expect(stacks.reduce((sum, { amount }) => sum + amount, 0)).toBeCloseTo(1300);
    expect(potMoves(award, drawing(3))).toMatchObject({ shown: 1300, counting: null }); // the label keeps the amount while it fades
  });

  it('put the chips of a raise on top of the bet, and all bets into the pot', () => {
    const state = playHand([20_000, 20_000], '600 1800 c | x x', { button: 0 });
    const [, , raise, , flop] = [...scenesOf(state, FULL)];
    const draw = drawing(2);
    expect(betMoves(raise, draw, 1)).toMatchObject({ shown: 1800, counting: { from: 200 }, piles: [{ amount: 200 }, { amount: 1800 }, { amount: 1600 }] });
    expect([0, 1].map((seat) => betMoves(flop, draw, seat)?.piles.map(({ amount }) => amount))).toEqual([[1800], [1800]]);
    expect(potMoves(flop, draw)?.piles.map(({ amount }) => amount)).toEqual([0, 3600]);
  });

  it('let the label of the pot glide aside for the first chips, and only for those', () => {
    const state = playHand([20_000, 20_000], '600 c | 400 c | x x', { button: 0 });
    const collects = [...scenesOf(state, FULL)].filter(({ times }) => times?.collect);
    expect(collects.slice(0, 2).map((scene) => potMoves(scene, drawing(2))?.shift !== null)).toEqual([true, false]);
  });

  it('gather the last bets beside the label, which still says how much there is to win', () => {
    // Everybody folds to a raise: after the refund there are 2.5 blinds in front of the players.
    const state = playHand([20_000, 20_000, 20_000], '600 f f', { button: 0 });
    const award = [...scenesOf(state, FULL)].find(({ times }) => times?.award)!;
    const draw = drawing(3);
    const pot = potPile(draw.table, '2.5', true, draw.text);
    const bet = betPile(draw.table.seats[0], '1', draw.text);
    const goal = betMoves(award, draw, 0)?.piles[0].motion?.frames.at(-1)?.transform;
    expect(potMoves(award, draw)?.shown).toBe(500);
    expect(goal).toMatch(`translate(${pot.x - bet.x}px, ${pot.y - bet.y}px)`);
  });

  it('pile up the bets that arrive in the pot, but no higher than the stack they become', () => {
    const state = playHand(Array.from({ length: 8 }, () => 20_000), 'c c c c c c c x', { button: 0 });
    const collect = [...scenesOf(state, FULL)].find(({ times }) => times?.collect)!;
    const draw = drawing(8);
    const landing = collect.now.seats.map(({ seat }) => {
      const y = Number(/, (-?[\d.]+)px/.exec(String(betMoves(collect, draw, seat)?.piles[0].motion?.frames.at(-1)?.transform))?.[1]);
      return y + betPile(draw.table.seats[seat], '1', draw.text).y;
    });
    const { y, size } = potPile(draw.table, '8', true, draw.text);
    const floors = landing.map((foot) => Math.round((y - foot) / (THICKNESS * size)));
    // 8 blinds are a stack of four chips: one green and three red ones.
    expect(floors).toEqual([0, 1, 2, 3, 3, 3, 3, 3]);
    expect(chipsFor(1600, 200)).toHaveLength(4);
  });

  it('hand back what nobody could call', () => {
    const state = playHand([20_000, 20_000, 5000], 'a f c', { button: 0 });
    const refund = [...scenesOf(state, FULL)].find((scene) => scene.now.seats[0].stack > (scene.before?.seats[0].stack ?? Infinity))!;
    expect(betMoves(refund, drawing(3), 0)).toMatchObject({ shown: 5000, counting: null, piles: [{ amount: 5000, motion: null }, { amount: 15_000 }] });
  });
});
