/** The drill and the coach at the table judge by the same charts, so they have to agree. */
import { beforeAll, describe, expect, it } from 'vitest';
import { Analyst } from '@/brain/analyst';
import { chartNodeOf } from '@/brain/chartNode';
import type { Engine } from '@/brain/engine';
import { publicPart, startHand } from '@/brain/hand';
import { testEngine } from '@/brain/testing';
import { chartNoise } from '@/coach/doubt';
import { verdict } from '@/coach/grade';
import type { Verdict } from '@/coach/types';
import { cardName, classFromName, COMBO_CLASS, COMBOS } from '@/poker/cards';
import { HERO, positions } from '@/poker/rules';
import { playHand } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import { createBook, follow, reaches, seek, type Book } from '../book';
import { lastOf, spotAfter, stepsOf, type Trail } from '../line';
import { judge } from './grade';
import { KINDS, plansFor } from './spots';

const BB = 200;
/** Somebody is all-in, and one who raised less has more behind. */
const ALL_IN = ['ra', 'fra', 'ffra'] as const;

/** The hand at the end of a trail, with the player to act in the first seat. */
function handAfter(trail: Trail, hole?: string, answer = ''): HandState {
  const { players, depth, position } = lastOf(trail);
  const button = (players - positions(players).indexOf(position!)) % players;
  const words = stepsOf(trail).map(({ kind, allIn, toBb }) => (kind === 'fold' ? 'f' : kind === 'check' ? 'x' : kind === 'call' ? 'c' : allIn ? 'a' : String(toBb * BB)));
  return playHand(Array<number>(players).fill(depth * BB), [...words, answer].join(' '), { button, bb: BB, sb: BB / 2, holes: [hole] });
}

const holeOf = (hand: number): string => COMBOS[COMBO_CLASS.indexOf(hand)].map(cardName).join(' ');

describe('the drill', () => {
  let engine: Engine;
  let book: Book;
  beforeAll(async () => {
    engine = await testEngine('coach');
    book = createBook({ chart: async (players, depth, line) => chartNodeOf(engine, players, depth, line) });
  });

  it('knows how sure a chart is, as the engine says it at the table', async () => {
    let calls = 0;
    let allIns = 0;
    for (const players of [2, 3, 6]) {
      for (const depth of [20, 100]) {
        const goals = KINDS.flatMap((kind) => plansFor(kind, players)).map((plan) => plan.pattern);
        const trails = [...goals.map((goal) => [goal, seek] as const), ...ALL_IN.map((goal) => [goal, follow] as const)];
        for (const [goal, go] of trails) {
          const trail = await go(book, { players, depth }, goal);
          if (!reaches(trail, goal)) continue;
          if (go === follow) allIns++;
          const state = handAfter(trail);
          startHand(engine, publicPart(state, state.config.seats.map(({ id }) => ({ id, style: 'gto' }))), 1);
          for (const e of state.events) if (e.t === 'action') engine.act(e.action);
          const facts = engine.facts(state.config.seats[HERO].hole, null, null)!;
          const place = `${players} players, ${depth} bb, ${goal}`;
          expect(facts.source, place).toBe('chart');
          const node = lastOf(trail);
          expect(facts.options.map(({ action }) => action.kind), place).toEqual(node.actions.map(({ kind }) => kind));
          facts.options.forEach(({ noise }, i) => expect(chartNoise(node.actions[i].kind, spotAfter(trail)), `${place}, ${node.actions[i].kind}`).toBeCloseTo(noise / BB, 4));
          calls += Number(facts.options.some(({ noise }) => noise > 0.05 * BB));
        }
      }
    }
    expect(calls).toBeGreaterThan(50);
    expect(allIns).toBeGreaterThan(2);
  });

  const atTheTable = async (trail: Trail, hand: number, choice: number): Promise<Verdict> => {
    const { kind, toBb } = lastOf(trail).actions[choice];
    const state = handAfter(trail, holeOf(hand), kind === 'fold' ? 'f' : kind === 'call' ? 'c' : String(toBb * BB));
    const coach = new Analyst(engine, () => performance.now());
    coach.see(state, state.config.seats.map(({ id }, seat) => ({ id, style: seat === HERO ? 'human' : 'gto' })));
    const { decisions } = await coach.review(state, () => {});
    return verdict(decisions.at(-1)!, 'standard');
  };

  it('forgives what the coach forgives in the big blind against one raise, and nothing else', async () => {
    const trail = await seek(book, { players: 2, depth: 100 }, 'R');
    const said = async (name: string, choice: number) => {
      const hand = classFromName(name);
      return [judge(trail, hand, choice).mark === 'wrong', !(await atTheTable(trail, hand, choice)).free];
    };
    const [fold, call] = [0, 1];
    for (const name of ['A2o', 'Q7o', 'K6o']) expect(await said(name, fold), name).toEqual([false, false]);
    expect(await said('T5o', call)).toEqual([false, false]);
    for (const name of ['AKo', '99', 'KTs', '86o']) expect(await said(name, fold), name).toEqual([true, true]);
    expect(await said('72o', call)).toEqual([true, true]);
  });
});
