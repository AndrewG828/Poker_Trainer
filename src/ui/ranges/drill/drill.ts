/**
 * The drill at work: it deals, takes an answer and deals again. It lives outside
 * the screen, so the question is still on the table after a look at the charts.
 */
import type { ChartIndex } from '@/brain/types';
import type { Rng } from '@/poker/cards';
import { createStore, type Readable, type Store } from '@/store/createStore';
import { fitSetup } from '../address';
import type { Book } from '../book';
import type { RangesMemory } from '../memory';
import { type Deal, dealNext } from './deal';
import { judge, type Verdict } from './grade';
import { type DrillLog, record } from './log';
import { plansFor } from './spots';

export interface Answer extends Verdict {
  /** Index into the actions of the chart. */
  readonly choice: number;
}

export type DrillState =
  /** The first question is on its way. */
  | { readonly at: 'start' }
  | { readonly at: 'question'; readonly deal: Deal }
  | { readonly at: 'answer'; readonly deal: Deal; readonly answer: Answer }
  /** There are no charts for what is to be practised. */
  | { readonly at: 'nothing' }
  | { readonly at: 'failure' };

/** At which table, and which situations. */
export type Practice = Pick<DrillLog, 'setup' | 'focus'>;

export interface Drill extends Readable<DrillState> {
  /** Deals the first question. One that is already on the table stays. */
  open(index: ChartIndex): void;
  /** Changes what is practised, and deals again. */
  choose(change: Partial<Practice>): void;
  answer(choice: number): void;
  next(): void;
}

interface DrillParts {
  readonly book: Book;
  readonly memory: Store<RangesMemory>;
  readonly rng: Rng;
}

/** Deals that are remembered, so that nothing comes again too soon. */
const KEPT = 20;

/** Heads-up nobody can raise before the blinds, so there is nothing to practise there. */
const withFocus = ({ setup, focus }: Practice): Practice => ({ setup, focus: focus !== 'all' && plansFor(focus, setup.players).length === 0 ? 'all' : focus });

export function createDrill({ book, memory, rng }: DrillParts): Drill {
  const state = createStore<DrillState>({ at: 'start' });
  let seen: readonly Deal[] = [];
  /** The next question. It is looked for while the player still reads about the last one. */
  let coming: Promise<Deal | null> | null = null;
  let isDealing = false;
  /** Goes up whenever what was being dealt is no longer wanted. */
  let round = 0;

  const look = (): Promise<Deal | null> => dealNext(book, memory.get().drill, seen, rng);

  const deal = async () => {
    const mine = ++round;
    isDealing = true;
    let next: DrillState;
    try {
      const found = await (coming ?? look());
      next = found ? { at: 'question', deal: found } : { at: 'nothing' };
    } catch {
      next = { at: 'failure' };
    }
    if (mine !== round) return;
    isDealing = false;
    coming = null;
    if (next.at === 'question') seen = [...seen, next.deal].slice(-KEPT);
    state.set(next);
  };

  const change = (practice: Practice) => {
    memory.update((old) => ({ ...old, drill: { ...old.drill, ...practice } }));
    coming = null;
    void deal();
  };

  return {
    get: state.get,
    subscribe: state.subscribe,
    open(index) {
      const { drill } = memory.get();
      const setup = fitSetup(index, drill.setup);
      if (setup.players !== drill.setup.players || setup.depth !== drill.setup.depth) return change(withFocus({ setup, focus: drill.focus }));
      const { at } = state.get();
      if (!isDealing && at !== 'question' && at !== 'answer') void deal();
    },
    choose: (part) => change(withFocus({ ...memory.get().drill, ...part })),
    answer(choice) {
      const now = state.get();
      if (now.at !== 'question' || isDealing) return;
      const verdict = judge(now.deal.trail, now.deal.hand, choice);
      memory.update((old) => ({ ...old, drill: record(old.drill, now.deal, verdict.mark !== 'wrong') }));
      coming = look();
      // It is looked at when it is needed.
      coming.catch(() => {});
      state.set({ at: 'answer', deal: now.deal, answer: { ...verdict, choice } });
    },
    next() {
      if (state.get().at === 'answer' && !isDealing) void deal();
    },
  };
}
