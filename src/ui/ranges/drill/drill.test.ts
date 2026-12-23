import { beforeEach, describe, expect, it } from 'vitest';
import { createMockBrain } from '@/brain/mock';
import type { Brain, ChartIndex } from '@/brain/types';
import { seededRng } from '@/poker/cards';
import { createTextArea } from '@/store/storage';
import { FakeStorage } from '@/store/testing';
import { createBook } from '../book';
import { usualAction } from '../hands';
import { lastOf } from '../line';
import { createMemory } from '../memory';
import { createDrill, type Drill, type DrillState } from './drill';

const INDEX: ChartIndex = { players: [2, 3, 4, 5, 6, 7, 8], depths: [20, 50, 100] };
const mock = createMockBrain({ delay: 0 });

let storage: FakeStorage;
beforeEach(() => {
  storage = new FakeStorage();
});

function start(chart: Brain['chart'] = mock.chart, seed = 4) {
  const memory = createMemory(createTextArea(() => storage));
  return { memory, drill: createDrill({ book: createBook({ chart }), memory, rng: seededRng(seed) }) };
}

/** The first state that is as wanted. */
const until = <A extends DrillState['at']>(drill: Drill, at: A): Promise<Extract<DrillState, { at: A }>> =>
  new Promise((resolve) => {
    const isThere = (now: DrillState): now is Extract<DrillState, { at: A }> => now.at === at;
    const look = () => {
      const now = drill.get();
      if (!isThere(now)) return;
      stop();
      resolve(now);
    };
    const stop = drill.subscribe(look);
    look();
  });

/** The answer that balanced play gives most often, or the one it gives least. */
const answerOf = ({ deal }: Extract<DrillState, { at: 'question' }>, isRight: boolean) => {
  const node = lastOf(deal.trail);
  const usual = usualAction(node, deal.hand);
  if (isRight) return usual;
  return node.freq.reduce((worst, row, i) => (row[deal.hand] < node.freq[worst][deal.hand] ? i : worst), 0);
};

describe('the drill', () => {
  it('asks, judges and goes on', async () => {
    const { drill, memory } = start();
    drill.open(INDEX);
    for (let i = 1; i <= 5; i++) {
      const question = await until(drill, 'question');
      drill.answer(answerOf(question, true));
      expect(drill.get()).toMatchObject({ at: 'answer', deal: question.deal, answer: { mark: 'right' } });
      expect(memory.get().drill).toMatchObject({ count: i, streak: i });
      drill.next();
    }
  });

  it('takes one answer only, and none before there is a question', async () => {
    const { drill, memory } = start();
    drill.answer(0);
    drill.next();
    expect(drill.get().at).toBe('start');
    drill.open(INDEX);
    drill.answer(0);
    await until(drill, 'question');
    drill.next();
    expect(drill.get().at).toBe('question');
    drill.answer(0);
    drill.answer(1);
    expect(memory.get().drill.count).toBe(1);
    drill.next();
    // The next question is on its way: this press was meant for the last one.
    drill.next();
    drill.answer(1);
    await until(drill, 'question');
    expect(memory.get().drill.count).toBe(1);
  });

  it('keeps the question while somebody looks at the charts', async () => {
    const { drill } = start();
    drill.open(INDEX);
    const { deal } = await until(drill, 'question');
    drill.open(INDEX);
    expect(drill.get()).toMatchObject({ at: 'question', deal });
    drill.answer(0);
    drill.open(INDEX);
    expect(drill.get()).toMatchObject({ at: 'answer', deal });
  });

  it('deals the last thing that was chosen, however fast somebody chooses', async () => {
    const { drill, memory } = start();
    drill.open(INDEX);
    drill.choose({ focus: 'reraise' });
    drill.choose({ setup: { players: 8, depth: 50 } });
    drill.choose({ focus: 'first' });
    const { deal } = await until(drill, 'question');
    expect(deal).toMatchObject({ players: 8, depth: 50 });
    expect(deal.line).toMatch(/^f*$/);
    // Nothing that was dealt for an older choice arrives later.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(drill.get()).toMatchObject({ at: 'question', deal });
    expect(memory.get().drill).toMatchObject({ focus: 'first', setup: { players: 8, depth: 50 } });
  });

  it('never deals a question that was prepared for something else', async () => {
    const { drill } = start();
    drill.open(INDEX);
    await until(drill, 'question');
    drill.answer(0);
    drill.choose({ setup: { players: 2, depth: 20 } });
    expect((await until(drill, 'question')).deal).toMatchObject({ players: 2, depth: 20 });
  });

  it('practises everything where the chosen situation does not exist', async () => {
    const { drill, memory } = start();
    drill.open(INDEX);
    drill.choose({ focus: 'raise' });
    drill.choose({ setup: { players: 2, depth: 100 } });
    await until(drill, 'question');
    expect(memory.get().drill.focus).toBe('all');
  });

  it('moves to a table that has charts', async () => {
    const { drill, memory } = start();
    drill.open({ players: [2], depths: [100] });
    expect((await until(drill, 'question')).deal.players).toBe(2);
    expect(memory.get().drill.setup).toEqual({ players: 2, depth: 100 });
  });

  it('goes on after a reload where it was', async () => {
    const first = start();
    first.drill.open(INDEX);
    first.drill.choose({ focus: 'blinds', setup: { players: 4, depth: 50 } });
    const question = await until(first.drill, 'question');
    first.drill.answer(answerOf(question, false));

    const second = start();
    expect(second.memory.get()).toEqual(first.memory.get());
    second.drill.open(INDEX);
    expect((await until(second.drill, 'question')).deal).toMatchObject({ players: 4, depth: 50 });
  });

  it('says when the charts do not come, and can be tried again', async () => {
    let isDown = true;
    const { drill } = start((...args) => (isDown ? Promise.reject(new Error('No connection')) : mock.chart(...args)));
    drill.open(INDEX);
    await until(drill, 'failure');
    isDown = false;
    drill.choose({});
    await until(drill, 'question');
  });

  it('says when there is nothing to practise', async () => {
    const { drill } = start((players, depth, line) => (line === '' ? mock.chart(players, depth, line) : Promise.reject(new Error('There is no chart for the line.'))));
    drill.open(INDEX);
    drill.choose({ focus: 'raise' });
    await until(drill, 'nothing');
    drill.choose({ focus: 'first' });
    await until(drill, 'question');
  });
});
