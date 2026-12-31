// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Brain, HandFacts } from '@/brain/types';
import type { SessionState } from '@/game/types';
import type { HandSummary } from '@/coach/types';
import type { FriendsState } from '@/online/friends';
import { createStore } from '@/store/createStore';
import { deleteAll, saveHand, summaries } from '@/store/history';
import { sampleRecord, sampleReview } from '@/store/testing';
import { analyse, analyses } from './analysis';
import { catchUp } from './catchUp';

type Table = Pick<SessionState, 'phase' | 'reviewing'>;

const game = vi.hoisted(() => ({
  brain: { init: vi.fn<Brain['init']>(), review: vi.fn<Brain['review']>() },
  session: null as unknown,
  friends: null as unknown,
}));
vi.mock('@/game/app', () => ({
  brain: game.brain,
  get session() {
    return game.session;
  },
  get friends() {
    return game.friends;
  },
}));

const CLOSED: Table = { phase: 'closed', reviewing: null };
const table = createStore<Table>(CLOSED);
game.session = table;
const friendsTable = createStore<Pick<FriendsState, 'stage'>>({ stage: 'none' });
game.friends = friendsTable;

const asked: { readonly hand: number; finish(): void; fail(): void }[] = [];
const seen = () => asked.map(({ hand }) => hand);

const later = (ms = 2000) => vi.advanceTimersByTimeAsync(ms);
const unreviewed = async () => (await summaries()).filter(({ reviewed }) => !reviewed).map(({ id }) => Number(id.slice(5)));

const store = async (n: number, changes: Partial<HandSummary> = {}) => {
  const record = sampleRecord(n, { reviewed: false, ...changes });
  await saveHand(record);
  return record;
};

let stop = () => {};
const visit = () => {
  stop = catchUp();
};

beforeEach(async () => {
  asked.length = 0;
  table.set(CLOSED);
  friendsTable.set({ stage: 'none' });
  location.hash = '#hands';
  await deleteAll();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  game.brain.init.mockReset().mockResolvedValue();
  game.brain.review.mockReset().mockImplementation(
    ({ config }) =>
      new Promise<HandFacts>((resolve, reject) => {
        asked.push({
          hand: Number(config.id.slice(5)),
          finish: () => resolve({ handId: config.id, decisions: [], luck: [], allInEv: null }),
          fail: () => reject(new Error('The solver stopped.')),
        });
      }),
  );
});

afterEach(async () => {
  stop();
  for (const { finish } of asked) finish();
  await later();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('reviews that never came', () => {
  it('are made up for one at a time, the newest hand first', async () => {
    for (const n of [1, 2, 3]) await store(n);
    await store(4, { reviewed: true });
    visit();
    await later();
    expect(seen()).toEqual([3]);
    await later(60_000);
    expect(seen()).toEqual([3]);
    asked[0].finish();
    await later();
    expect(await unreviewed()).toEqual([1, 2]);
    expect(seen()).toEqual([3, 2]);
    asked[1].finish();
    await later();
    asked[2].finish();
    await later(60_000);
    expect(await unreviewed()).toEqual([]);
    expect(seen()).toEqual([3, 2, 1]);
  });

  it('wait until nothing is being played', async () => {
    await store(1);
    table.set({ phase: 'your-turn', reviewing: null });
    visit();
    for (const phase of ['loading', 'playing', 'thinking', 'your-turn'] as const) {
      table.set({ phase, reviewing: null });
      await later(10_000);
      expect(seen()).toEqual([]);
    }
    table.set({ phase: 'over', reviewing: { done: 0, total: 1 } });
    await later(10_000);
    expect(seen()).toEqual([]);
    table.set({ phase: 'over', reviewing: null });
    await later();
    expect(seen()).toEqual([1]);
  });

  it('do not begin while the table is open, or while nobody looks at the page', async () => {
    await store(1);
    location.hash = '#table';
    visit();
    await later(10_000);
    expect(seen()).toEqual([]);
    const isVisible = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    location.hash = '#play';
    dispatchEvent(new Event('hashchange'));
    await later(10_000);
    expect(seen()).toEqual([]);
    isVisible.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await later();
    expect(seen()).toEqual([1]);
  });

  it('let a hand go first that the player asks for', async () => {
    await store(2);
    void analyse(await store(1));
    visit();
    await later(10_000);
    expect(seen()).toEqual([1]);
    asked[0].finish();
    await later();
    expect(seen()).toEqual([1, 2]);
  });

  it('that fail are left alone until the next visit', async () => {
    for (const n of [1, 2]) await store(n);
    visit();
    await later();
    asked[0].fail();
    await later();
    expect(seen()).toEqual([2, 1]);
    asked[1].finish();
    await later(600_000);
    expect(seen()).toEqual([2, 1]);
    expect(await unreviewed()).toEqual([2]);
    expect(analyses.get().get('hand-2')).toEqual({ step: 'failed' });

    stop();
    visit();
    await later();
    expect(seen()).toEqual([2, 1, 2]);
    asked[2].finish();
    await later();
    expect(await unreviewed()).toEqual([]);
  });

  it('are not given up when only the engine could not be loaded', async () => {
    await store(1);
    game.brain.init.mockRejectedValueOnce(new Error('No connection.'));
    visit();
    await later(60_000);
    expect(seen()).toEqual([]);
    expect(analyses.get().size).toBe(0);
    location.hash = '#progress';
    dispatchEvent(new Event('hashchange'));
    await later();
    expect(seen()).toEqual([1]);
  });

  it('are found for hands of an older version that had one all along', async () => {
    const record = sampleRecord(1, { reviewed: false });
    const review = { ...sampleReview('hand-1'), decisions: [], focus: -1 };
    await saveHand({ ...record, review });
    visit();
    await later();
    expect(await unreviewed()).toEqual([]);
    expect(seen()).toEqual([]);
  });

  it('are not looked for any more once it is stopped', async () => {
    visit();
    stop();
    await store(1);
    await later(60_000);
    expect(seen()).toEqual([]);
  });
});
