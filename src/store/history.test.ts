import * as fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DecisionSummary, Grade, HandSummary } from '@/coach/types';
import { decisionsIn, replay } from '@/poker/script';
import type { SeatStart } from '@/poker/types';
import { BIG_HAND_BB, createHistory, decodeRecord, FULL_HANDS, selectHands, type HandHistory } from './history';
import { memoryDatabase, openDatabase, type Database } from './storage';
import { FakeIndexedDb, sampleRecord, sampleReview, sampleSummary } from './testing';
import type { HandRecord } from './types';

const decision = (grade: Grade): DecisionSummary => ({
  street: 1,
  spot: 'vs-bet',
  position: 'BTN',
  inPosition: true,
  initiative: false,
  betFaced: 0.5,
  did: 'passive',
  gto: { fold: 0.2, passive: 0.5, aggressive: 0.3 },
  grade,
  lossBb: 1,
  trivial: false,
  templateId: 'X',
});

const ids = (hands: readonly HandSummary[]) => hands.map((hand) => hand.id);
/** The row in which the database has the full hand. */
const rowOf = (n: number) => `hand-${n}.${sampleSummary(n).time.toString(36)}`;

/** The same id, but other cards: what a second page deals at the same table. */
function otherHand(n: number, changes: Partial<HandSummary> = {}): HandRecord {
  const { summary, script, bots } = sampleRecord(n, { net: -100 * n, hole: [40, 36], ...changes });
  const seats = script.config.seats.map((seat, i): SeatStart => (i === 0 ? { ...seat, hole: summary.hole } : seat));
  return { summary, script: { ...script, config: { ...script.config, seats } }, bots, review: null, leftOut: [] };
}

it('lists show the newest hand first, and only what their filter lets through', () => {
  const hands = [
    sampleSummary(1, { net: -BIG_HAND_BB * 1000 }),
    sampleSummary(2, { decisions: [decision('good'), decision('mistake')] }),
    sampleSummary(3, { practice: true, net: 90_000, decisions: [decision('blunder')] }),
    sampleSummary(4, { decisions: [decision('inaccuracy')] }),
    sampleSummary(5, { net: BIG_HAND_BB * 1000 - 1, decisions: [decision('blunder')] }),
  ];
  expect(ids(selectHands(hands, 'all'))).toEqual(['hand-5', 'hand-4', 'hand-2', 'hand-1']);
  expect(ids(selectHands(hands, 'mistakes'))).toEqual(['hand-5', 'hand-2']);
  expect(ids(selectHands(hands, 'big'))).toEqual(['hand-1']);
  expect(ids(selectHands(hands, 'practice'))).toEqual(['hand-3']);
});

describe('hand history', () => {
  let fake: FakeIndexedDb;
  const database = (): Database => openDatabase({ name: 't', version: 1, tables: ['summaries', 'hands'], factory: () => fake.factory, onHealth: () => {} });
  const open = () => createHistory(database());
  const MINUTE = 60_000;
  /** With the clock in the hands of the test: lets the database answer, and time pass. */
  const after = async <T>(ms: number, work?: Promise<T>): Promise<T | undefined> => {
    await vi.advanceTimersByTimeAsync(ms);
    return work;
  };
  const fullDisk = () => new DOMException('Full.', 'QuotaExceededError');

  beforeEach(() => {
    fake = new FakeIndexedDb();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('knows of an older hand that its last decision was not the player’s', () => {
    const { script } = sampleRecord(1);
    const count = decisionsIn(replay(script));
    expect(count).toBeGreaterThan(0);
    expect(decodeRecord({ script, bots: [], leftEarly: true })?.leftOut).toEqual([count - 1]);
    expect(decodeRecord({ script, bots: [], leftEarly: false })?.leftOut).toEqual([]);
    expect(decodeRecord({ script, bots: [], leftOut: [0], leftEarly: true })?.leftOut).toEqual([0]);
  });

  it('keeps hands for the next visit', async () => {
    const history = open();
    await history.saveHand(sampleRecord(1));
    await history.saveHand(sampleRecord(2));
    const next = open();
    expect(ids(await next.summaries())).toEqual(['hand-1', 'hand-2']);
    expect(await next.getHand('hand-2')).toEqual(sampleRecord(2));
    expect(next.hasRecord('hand-2')).toBe(true);
    expect(await next.getHand('unknown')).toBeNull();
  });

  it('adds the review when it is ready, with tidy numbers', async () => {
    const history = open();
    const record = sampleRecord(1);
    // Not awaited on purpose: the session does not wait either.
    void history.saveHand(record);
    const summary = { ...record.summary, lossBb: 2.46891, decisions: [decision('mistake')] };
    void history.updateReview('hand-1', sampleReview('hand-1'), summary);
    expect((await history.getHand('hand-1'))?.review?.decisions).toHaveLength(2);
    const next = open();
    const stored = await next.getHand('hand-1');
    expect(stored?.review?.decisions[0].facts.equity).toBe(0.3333);
    expect(stored?.review?.decisions[0].facts.rangeGrid[1]).toBeCloseTo(Math.PI % 1, 4);
    expect(stored?.summary).toEqual({ ...summary, lossBb: 2.4689 });
    expect(ids(selectHands(await next.summaries(), 'mistakes'))).toEqual(['hand-1']);
  });

  it('turns numbers that are not numbers into 0 instead of losing the hand', async () => {
    await open().saveHand(sampleRecord(1, { lossBb: NaN, expectedNet: Infinity }));
    expect((await open().summaries())[0]).toMatchObject({ lossBb: 0, expectedNet: 0 });
  });

  it('sorts by time, whatever order the hands arrive in, and replaces a hand saved twice', async () => {
    const history = open();
    for (const n of [3, 1, 2]) await history.saveHand(sampleRecord(n));
    await history.saveHand(sampleRecord(1, { net: 7 }));
    for (const view of [history, open()]) {
      expect(ids(await view.summaries())).toEqual(['hand-1', 'hand-2', 'hand-3']);
      expect((await view.summaries())[0].net).toBe(7);
    }
  });

  it('tells subscribers about every change and loads for the first one', async () => {
    await open().saveHand(sampleRecord(1));
    const history = open();
    const listener = vi.fn();
    expect(history.get()).toBeNull();
    const stop = history.subscribe(listener);
    await history.summaries();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(ids(history.get()!)).toEqual(['hand-1']);
    const before = history.get();
    await history.saveHand(sampleRecord(2));
    expect(listener).toHaveBeenCalledTimes(2);
    expect(history.get()).not.toBe(before);
    stop();
    await history.deleteAll();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('deletes everything, and a review that comes late does not bring a hand back', async () => {
    const history = open();
    await history.saveHand(sampleRecord(1));
    await history.deleteAll();
    await history.updateReview('hand-1', sampleReview('hand-1'), sampleSummary(1));
    for (const view of [history, open()]) {
      expect(await view.summaries()).toEqual([]);
      expect(await view.getHand('hand-1')).toBeNull();
    }
    await history.saveHand(sampleRecord(2));
    expect(ids(await open().summaries())).toEqual(['hand-2']);
  });

  it('says so when it could not delete', async () => {
    const history = open();
    await history.saveHand(sampleRecord(1));
    fake.faults = [new Error('no'), new Error('no')];
    await expect(history.deleteAll()).rejects.toThrow('no');
    expect(ids(await history.summaries())).toEqual(['hand-1']);
  });

  it('keeps going in memory when the disk is full, and stores everything by itself once there is room', async () => {
    vi.useFakeTimers();
    const history = open();
    await after(100, history.saveHand(sampleRecord(1)));
    fake.faults = [fullDisk()];
    await after(100, history.saveHand(sampleRecord(2)));
    // Within a minute it does not try again, so this one is not even attempted.
    await after(100, history.updateReview('hand-2', sampleReview('hand-2'), sampleSummary(2, { net: 99 })));
    expect(ids(await history.summaries())).toEqual(['hand-1', 'hand-2']);
    expect((await history.getHand('hand-2'))?.review?.handId).toBe('hand-2');
    expect((await after(100, history.dump()))?.records).toHaveLength(2);
    expect(ids((await after(100, open().summaries()))!)).toEqual(['hand-1']);

    await after(MINUTE);
    const next = open();
    expect(ids((await after(100, next.summaries()))!)).toEqual(['hand-1', 'hand-2']);
    const stored = await after(100, next.getHand('hand-2'));
    expect(stored?.review?.handId).toBe('hand-2');
    expect(stored?.summary.net).toBe(99);
  });

  it('tries again every minute, also after the clock was set back by a day', async () => {
    vi.useFakeTimers();
    const history = open();
    await after(100, history.saveHand(sampleRecord(1)));
    fake.faults = [fullDisk(), fullDisk(), fullDisk()];
    await after(100, history.saveHand(sampleRecord(2)));
    vi.setSystemTime(Date.now() - 24 * 60 * MINUTE);
    await after(2 * MINUTE);
    expect(ids((await after(100, open().summaries()))!)).toEqual(['hand-1']);
    await after(MINUTE);
    expect(ids((await after(100, open().summaries()))!)).toEqual(['hand-1', 'hand-2']);
    // And then it stops.
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps the order of a hand and its review when storing the hand fails', async () => {
    vi.useFakeTimers();
    const history = open();
    await after(100, history.summaries());
    fake.faults = [fullDisk()];
    void history.saveHand(sampleRecord(1));
    await after(100, history.updateReview('hand-1', sampleReview('hand-1'), sampleSummary(1, { net: 99 })));
    await after(MINUTE);
    const stored = await after(100, open().getHand('hand-1'));
    expect(stored?.review?.handId).toBe('hand-1');
    expect(stored?.summary.net).toBe(99);
  });

  it('stores a hand that is saved while another one is being written', async () => {
    vi.useFakeTimers();
    const history = open();
    await after(10, history.summaries());
    fake.faults = [50];
    const first = history.saveHand(sampleRecord(1));
    await after(20);
    const second = history.saveHand(sampleRecord(2));
    await after(100, Promise.all([first, second]));
    expect(ids((await after(10, open().summaries()))!)).toEqual(['hand-1', 'hand-2']);
  });

  it('after a failure, deleting everything is final, and new hands are stored at once', async () => {
    const history = open();
    await history.saveHand(sampleRecord(1));
    fake.faults = [fullDisk()];
    await history.saveHand(sampleRecord(2));
    await history.deleteAll();
    await history.saveHand(sampleRecord(3));
    expect(ids(await history.summaries())).toEqual(['hand-3']);
    expect(ids(await open().summaries())).toEqual(['hand-3']);
  });

  it('has no full hand to show while the disk cannot be read', async () => {
    const history = open();
    await history.saveHand(sampleRecord(1));
    fake.faults = [new Error('lost'), new Error('lost')];
    expect(await history.getHand('hand-1')).toBeNull();
    expect(await history.getHand('hand-1')).toEqual(sampleRecord(1));
  });

  it('works without any database', async () => {
    fake.opening = 'refuses';
    const history = open();
    await history.saveHand(sampleRecord(1));
    await history.updateReview('hand-1', sampleReview('hand-1'), sampleSummary(1));
    expect((await history.getHand('hand-1'))?.review?.handId).toBe('hand-1');
    expect(ids(await history.summaries())).toEqual(['hand-1']);
  });

  it('nobody waits for a disk that does not answer', async () => {
    vi.useFakeTimers();
    const history = open();
    await after(100, history.saveHand(sampleRecord(1)));
    fake.faults = ['hang', 'hang'];
    let isSaved = false;
    void history.saveHand(sampleRecord(2)).then(() => (isSaved = true));
    // No time passes here.
    expect(ids(await history.summaries())).toEqual(['hand-1', 'hand-2']);
    expect(await history.getHand('hand-2')).toEqual(sampleRecord(2));
    expect(isSaved).toBe(false);
    await after(15_000);
    expect(isSaved).toBe(true);
    await after(MINUTE);
    expect(ids((await after(100, open().summaries()))!)).toEqual(['hand-1', 'hand-2']);
  });

  it('shows an empty list when the disk cannot be read, touches nothing there, and has everything as soon as it works', async () => {
    await open().saveHand(sampleRecord(1));
    const history = open();
    // Both reads and both second tries.
    fake.faults = Array.from({ length: 4 }, () => new Error('broken'));
    expect(await history.summaries()).toEqual([]);
    await history.saveHand(sampleRecord(2));
    for (const view of [history, open()]) {
      expect(ids(await view.summaries())).toEqual(['hand-1', 'hand-2']);
      expect(await view.getHand('hand-1')).toEqual(sampleRecord(1));
    }
  });

  it('a database that opens late loses no hand and hides none', async () => {
    vi.useFakeTimers();
    await after(100, open().saveHand(sampleRecord(1)));
    fake.opening = 'hangs';
    const history = open();
    const listener = vi.fn();
    history.subscribe(listener);
    await after(10_000);
    expect(history.get()).toEqual([]);
    await after(10_000, history.saveHand(sampleRecord(2)));
    await after(100, history.saveHand(sampleRecord(3)));
    expect(ids(history.get()!)).toEqual(['hand-2', 'hand-3']);
    fake.opening = 'works';
    await after(2 * MINUTE);
    expect(ids(history.get()!)).toEqual(['hand-1', 'hand-2', 'hand-3']);
    for (const view of [history, open()]) {
      expect(ids((await after(100, view.summaries()))!)).toEqual(['hand-1', 'hand-2', 'hand-3']);
      expect(await after(100, view.getHand('hand-1'))).toEqual(sampleRecord(1));
      expect(await after(100, view.getHand('hand-3'))).toEqual(sampleRecord(3));
    }
    // It also comes back when nothing is saved in the meantime.
    fake.opening = 'hangs';
    const reader = open();
    expect(await after(10_000, reader.summaries())).toEqual([]);
    fake.opening = 'works';
    await after(MINUTE);
    expect(reader.get()).toHaveLength(3);
  });

  it('does not claim to have deleted or exported what it cannot reach', async () => {
    vi.useFakeTimers();
    await after(100, open().saveHand(sampleRecord(1)));
    fake.opening = 'hangs';
    const history = open();
    const deleting = expect(history.deleteAll()).rejects.toThrow('did not answer');
    const exporting = expect(history.dump()).rejects.toThrow('did not answer');
    await after(MINUTE);
    await Promise.all([deleting, exporting]);
    fake.opening = 'works';
    expect((await after(100, history.dump()))?.records).toEqual([sampleRecord(1)]);
    expect(ids((await after(100, open().summaries()))!)).toEqual(['hand-1']);
    await after(100, history.deleteAll());
    expect(await after(100, open().summaries())).toEqual([]);
  });

  it('what is called after a deletion happens after it', async () => {
    const history = open();
    await history.saveHand(sampleRecord(1));
    void history.deleteAll();
    void history.saveHand(sampleRecord(2));
    for (const view of [history, open()]) expect(ids(await view.summaries())).toEqual(['hand-2']);
    expect(await history.getHand('hand-2')).toEqual(sampleRecord(2));
  });

  it('skips damage and keeps the rest', async () => {
    const history = open();
    for (const n of [1, 2, 3]) await history.saveHand(sampleRecord(n));
    const summaries = fake.tables.get('summaries')!;
    const hands = fake.tables.get('hands')!;
    const page = summaries.get('p000000')!;
    const list = JSON.parse(page.text);
    list[1] = { id: 'hand-2', from: 'the future' };
    summaries.set('p000000', { id: 'p000000', text: JSON.stringify(list) });
    summaries.set('p000001', { id: 'p000001', text: '[{"id":' });
    hands.set(rowOf(1), { id: rowOf(1), text: '{"script":5}' });
    hands.set(rowOf(3), { id: rowOf(3), text: JSON.stringify({ ...sampleRecord(3), review: { broken: true } }) });

    const next = open();
    expect(ids(await next.summaries())).toEqual(['hand-1', 'hand-3']);
    expect(await next.getHand('hand-1')).toBeNull();
    expect(await next.getHand('hand-3')).toEqual(sampleRecord(3));
    await next.saveHand(sampleRecord(4));
    expect(ids(await open().summaries())).toEqual(['hand-1', 'hand-3', 'hand-4']);
    // Changing a page keeps entries this version cannot read.
    await next.updateReview('hand-1', sampleReview('hand-1'), sampleSummary(1));
    expect(summaries.get('p000000')!.text).toContain('the future');
  });

  it('remembers which hands still wait for a review', async () => {
    const history = open();
    for (const n of [1, 2, 3]) await history.saveHand(sampleRecord(n, { reviewed: false }));
    await history.updateReview('hand-2', sampleReview('hand-2'), sampleSummary(2));
    const next = open();
    expect(next.unreviewed()).toEqual([]);
    await next.summaries();
    for (const view of [history, next]) expect(ids(view.unreviewed())).toEqual(['hand-3', 'hand-1']);
    fake.tables.get('hands')!.delete(rowOf(3));
    const last = open();
    expect((await last.summaries()).map(({ reviewed }) => reviewed)).toEqual([false, true, false]);
    expect(ids(last.unreviewed())).toEqual(['hand-1']);
  });

  it('finds the hands without a review among those of an older version, which did not mark them', async () => {
    const flags = { ...sampleSummary(1).flags, vpip: false, sawFlop: false };
    const old = open();
    await old.saveHand(sampleRecord(1, { decisions: [decision('mistake')] }));
    await old.saveHand(sampleRecord(2));
    await old.saveHand(sampleRecord(3, { flags, net: 500 }));
    await old.saveHand(sampleRecord(4, { flags, net: 0 }));
    const page = fake.tables.get('summaries')!.get('p000000')!;
    const unmarked = JSON.parse(page.text).map(({ reviewed: _, ...hand }: HandSummary) => hand);
    fake.tables.get('summaries')!.set(page.id, { ...page, text: JSON.stringify(unmarked) });

    const history = open();
    expect((await history.summaries()).map(({ reviewed }) => reviewed)).toEqual([true, false, true, false]);
    await history.updateReview('hand-2', sampleReview('hand-2'), sampleSummary(2, { decisions: [decision('best')] }));
    for (const view of [history, open()]) {
      expect(ids(await view.summaries())).toEqual(['hand-1', 'hand-2', 'hand-3', 'hand-4']);
      expect(ids(view.unreviewed())).toEqual(['hand-4']);
    }
  });

  it('two tabs do not overwrite each other', async () => {
    const one = open();
    const two = open();
    await one.summaries();
    await two.summaries();
    await one.saveHand(sampleRecord(1));
    await two.saveHand(sampleRecord(2));
    await one.saveHand(sampleRecord(3));
    expect(ids(await open().summaries())).toEqual(['hand-1', 'hand-2', 'hand-3']);
  });

  it('two tabs that deal different hands with the same number keep both, each with its own review', async () => {
    const one = open();
    const two = open();
    await Promise.all([one.summaries(), two.summaries()]);
    const [mine, theirs] = [sampleRecord(1), otherHand(1, { time: sampleSummary(1).time + 5000 })];
    // Neither knows of the other, and the reviews come later.
    await one.saveHand(mine);
    await two.saveHand(theirs);
    await two.updateReview('hand-1', sampleReview('hand-1', 1), { ...theirs.summary, lossBb: 2 });
    await one.updateReview('hand-1', sampleReview('hand-1', 2), { ...mine.summary, lossBb: 1 });
    for (const [page, loss] of [[one, 1], [two, 2]] as const) {
      expect((await page.getHand('hand-1'))?.review?.decisions).toHaveLength(3 - loss);
      expect((await page.getHand('hand-1'))?.summary.lossBb).toBe(loss);
    }

    const next = open();
    const [first, second] = await next.summaries();
    expect([first.net, second.net]).toEqual([mine.summary.net, theirs.summary.net]);
    // The latest is the one the table asks for.
    expect(second.id).toBe('hand-1');
    expect(first.id).not.toBe('hand-1');
    expect(await next.getHand('hand-1')).toMatchObject({ script: theirs.script, summary: { lossBb: 2 } });
    expect(await next.getHand(first.id)).toMatchObject({ script: mine.script, summary: { lossBb: 1, id: first.id } });
    expect((await next.getHand(first.id))?.review?.decisions).toHaveLength(2);

    // Under its new id a hand can be reviewed again, and a backup has both.
    await next.updateReview(first.id, sampleReview('hand-1', 3), { ...first, lossBb: 4 });
    const { summaries, records } = await next.dump();
    const copy = open();
    await copy.restore(summaries, records);
    for (const view of [next, copy, open()]) {
      expect((await view.summaries()).map(({ id, lossBb }) => [id, lossBb])).toEqual([[first.id, 4], ['hand-1', 2]]);
      expect((await view.getHand(first.id))?.review?.decisions).toHaveLength(3);
      expect((await view.getHand('hand-1'))?.review?.decisions).toHaveLength(1);
    }
  });

  it('keeps the hands from before when a table that came back older deals the same numbers again', async () => {
    for (const n of [1, 2]) await open().saveHand(sampleRecord(n));
    const history = open();
    const again = [1, 2].map((n) => otherHand(n, { time: sampleSummary(10 + n).time }));
    for (const record of again) await history.saveHand(record);
    // The review of an older one is still on its way.
    await history.updateReview('hand-1', sampleReview('hand-1'), sampleSummary(1, { lossBb: 7 }));
    for (const view of [history, open()]) {
      const list = await view.summaries();
      expect(list.map(({ net }) => net)).toEqual([500, 500, -100, -200]);
      expect(ids(list).slice(2)).toEqual(['hand-1', 'hand-2']);
      expect(new Set(ids(list)).size).toBe(4);
      expect(await view.getHand('hand-1')).toEqual(again[0]);
      expect(await view.getHand(list[0].id)).toMatchObject({ script: sampleRecord(1).script, summary: { lossBb: 7 }, review: { handId: 'hand-1' } });
    }
  });

  it('loses no hand and mixes up none, whatever ids two tabs and new visits give them', async () => {
    const step = fc.record({ who: fc.nat({ max: 1 }), n: fc.nat({ max: 2 }), does: fc.constantFrom('save', 'save', 'review', 'reload') });
    await fc.assert(
      fc.asyncProperty(fc.array(step, { maxLength: 24 }), async (steps) => {
        fake = new FakeIndexedDb();
        const tabs = [open(), open()];
        const saved: HandRecord[] = [];
        const reviewed = new Set<HandRecord>();
        for (const { who, n, does } of steps) {
          if (does === 'reload') tabs[who] = open();
          else if (does === 'save') {
            // What was won tells the hands apart, and the cards are never the same.
            const k = saved.length + 1;
            const record = otherHand(n, { net: k, time: sampleSummary(k).time, hole: [6 + k, 7 + k] });
            saved.push(record);
            await tabs[who].saveHand(record);
          } else {
            const record = saved.at(-1 - n);
            if (!record || !(await tabs[who].summaries()).some(({ net }) => net === record.summary.net)) continue;
            reviewed.add(record);
            await tabs[who].updateReview(record.summary.id, sampleReview(record.summary.id, 1), { ...record.summary, lossBb: record.summary.net });
          }
        }
        for (const view of [open(), ...tabs]) {
          const list = await view.summaries();
          expect(new Set(ids(list)).size).toBe(list.length);
          if (view !== tabs[0] && view !== tabs[1]) expect(list.map(({ net }) => net)).toEqual(saved.map(({ summary }) => summary.net));
          for (const { id, net, lossBb } of list) {
            const record = saved[net - 1];
            const found = await view.getHand(id);
            expect(found?.script).toEqual(record.script);
            if (view === tabs[0] || view === tabs[1]) continue;
            expect(lossBb).toBe(reviewed.has(record) ? net : 0);
            expect(found?.review === null).toBe(!reviewed.has(record));
          }
        }
      }),
      { numRuns: 40 },
    );
  });

  it('still finds what older versions have stored under the id alone', async () => {
    const history = open();
    for (const n of [1, 2]) await history.saveHand(sampleRecord(n));
    const hands = fake.tables.get('hands')!;
    for (const n of [1, 2]) {
      hands.set(`hand-${n}`, { id: `hand-${n}`, text: hands.get(rowOf(n))!.text });
      hands.delete(rowOf(n));
    }
    const next = open();
    expect(await next.getHand('hand-1')).toEqual(sampleRecord(1));
    await next.updateReview('hand-1', sampleReview('hand-1'), sampleSummary(1));
    await next.saveHand(otherHand(1, { time: sampleSummary(3).time }));
    const last = open();
    const [first] = await last.summaries();
    expect(await last.getHand(first.id)).toMatchObject({ script: sampleRecord(1).script, review: { handId: 'hand-1' } });
    expect(await last.getHand('hand-1')).toMatchObject({ summary: { net: -100 }, review: null });
    expect([...hands.keys()].filter((id) => id.startsWith('hand-1'))).toHaveLength(2);
  });

  it('a backup has the hands of all tabs, and none that another tab has deleted', async () => {
    const one = open();
    const two = open();
    await Promise.all([one.summaries(), two.summaries()]);
    await one.saveHand(sampleRecord(1));
    await two.saveHand(sampleRecord(2));
    await two.updateReview('hand-2', sampleReview('hand-2'), sampleSummary(2));
    const { summaries, records } = await one.dump();
    expect(ids(summaries)).toEqual(['hand-1', 'hand-2']);
    expect(records.map(({ review }) => review !== null)).toEqual([false, true]);
    // The list on the screen has caught up as well.
    expect(ids(one.get()!)).toEqual(['hand-1', 'hand-2']);
    expect(one.hasRecord('hand-2')).toBe(true);

    await two.deleteAll();
    await two.saveHand(sampleRecord(3));
    expect(ids((await one.dump()).summaries)).toEqual(['hand-3']);
    expect(one.hasRecord('hand-1')).toBe(false);
    // A review that comes late does not bring a hand back that another tab has deleted.
    await one.updateReview('hand-1', sampleReview('hand-1'), sampleSummary(1));
    expect(ids(await open().summaries())).toEqual(['hand-3']);
  });

  it('a backup keeps what only this page has', async () => {
    vi.useFakeTimers();
    const history = open();
    await after(100, history.saveHand(sampleRecord(1)));
    await after(100, open().saveHand(sampleRecord(2)));
    fake.faults = [fullDisk()];
    await after(100, history.saveHand(sampleRecord(3)));
    const backup = await after(100, history.dump());
    expect(ids(backup!.summaries)).toEqual(['hand-1', 'hand-2', 'hand-3']);
    expect(backup!.records.map(({ summary }) => summary.id)).toEqual(['hand-1', 'hand-2', 'hand-3']);
    await after(MINUTE);
    expect(ids((await after(100, open().summaries()))!)).toEqual(['hand-1', 'hand-2', 'hand-3']);
  });

  it('exports and restores', async () => {
    const history = open();
    await history.saveHand(sampleRecord(1));
    const { summaries, records } = await history.dump();
    expect(summaries).toEqual([sampleSummary(1)]);
    expect(records).toEqual([sampleRecord(1)]);

    await history.restore([sampleSummary(8), sampleSummary(7), sampleSummary(8, { net: 1 })], [sampleRecord(8)]);
    for (const view of [history, open()]) {
      expect(await view.summaries()).toEqual([sampleSummary(7), sampleSummary(8, { net: 1 })]);
      expect(await view.getHand('hand-1')).toBeNull();
      expect((await view.getHand('hand-8'))?.script).toEqual(sampleRecord(8).script);
      expect(await view.getHand('hand-7')).toBeNull();
    }
    fake.faults = [new DOMException('Full.', 'QuotaExceededError')];
    await expect(history.restore([], [])).rejects.toMatchObject({ name: 'QuotaExceededError' });
    expect(await history.summaries()).toHaveLength(2);
  });
});

describe('a long history', () => {
  let db: Database;
  let history: HandHistory;
  const EXTRA = 250;

  beforeEach(async () => {
    db = memoryDatabase();
    history = createHistory(db);
    for (let n = 1; n <= FULL_HANDS + EXTRA; n++) await history.saveHand(sampleRecord(n));
  });

  it('keeps every summary but only the latest full hands', async () => {
    for (const view of [history, createHistory(db)]) {
      expect(await view.summaries()).toHaveLength(FULL_HANDS + EXTRA);
      expect(await db.ids('hands')).toHaveLength(FULL_HANDS);
      expect(await view.getHand(`hand-${EXTRA}`)).toBeNull();
      expect(view.hasRecord(`hand-${EXTRA}`)).toBe(false);
      expect(await view.getHand(`hand-${EXTRA + 1}`)).toEqual(sampleRecord(EXTRA + 1));
    }
    // Many hands share a page, and no page grows far beyond its size.
    const sizes = (await db.all('summaries')).map((row) => (JSON.parse(row.text) as unknown[]).length);
    expect(sizes.reduce((a, b) => a + b)).toBe(FULL_HANDS + EXTRA);
    expect(Math.max(...sizes)).toBe(100);
  });

  it('keeps the hand that was just played when the clock was set back', async () => {
    const past = sampleSummary(1).time - 24 * 3_600_000;
    const next = createHistory(db);
    await next.saveHand(sampleRecord(9000, { time: past }));
    await next.updateReview('hand-9000', sampleReview('hand-9000'), sampleSummary(9000, { time: past }));
    const later = createHistory(db);
    await later.saveHand(sampleRecord(9001, { time: past + 1000 }));
    for (const view of [next, later, createHistory(db)]) {
      expect((await view.getHand('hand-9000'))?.review?.handId).toBe('hand-9000');
      expect(await view.getHand(`hand-${EXTRA + 1}`)).toBeNull();
    }
    expect(await db.ids('hands')).toHaveLength(FULL_HANDS);
  });

  it('drops records without a hand first', async () => {
    await db.write([{ table: 'hands', put: { id: 'zz-orphan', text: '{}' } }]);
    await createHistory(db).saveHand(sampleRecord(9000));
    const kept = await db.ids('hands');
    expect(kept).toHaveLength(FULL_HANDS);
    expect(kept).not.toContain('zz-orphan');
    expect(kept).not.toContain(rowOf(EXTRA + 1));
    expect(kept).toContain(rowOf(EXTRA + 2));
  });

  it('takes the latest full hands from a backup that has more', async () => {
    const history = createHistory(memoryDatabase());
    const records = Array.from({ length: FULL_HANDS + 3 }, (_, n) => sampleRecord(n));
    await history.restore(records.map(({ summary }) => summary), records);
    expect(await history.getHand('hand-2')).toBeNull();
    for (const n of [3, FULL_HANDS + 2]) expect(await history.getHand(`hand-${n}`)).toEqual(sampleRecord(n));
    expect((await history.summaries()).length).toBe(FULL_HANDS + 3);
  });

  it('goes on filling the last page after a restart', async () => {
    const next = createHistory(db);
    for (let n = 1; n <= 60; n++) await next.saveHand(sampleRecord(5000 + n));
    const sizes = (await db.all('summaries')).map((row) => (JSON.parse(row.text) as unknown[]).length);
    expect(sizes.slice(-2)).toEqual([100, 10]);
    expect(sizes.slice(0, -1).every((size) => size === 100)).toBe(true);
  });

  it('keeps one version of a hand that is finished again, because the table came back older than the hands', async () => {
    const id = `hand-${FULL_HANDS + EXTRA}`;
    const again = sampleRecord(FULL_HANDS + EXTRA, { net: -900, time: sampleSummary(5000).time });
    await createHistory(db).saveHand(again);
    const next = createHistory(db);
    await next.updateReview(id, sampleReview(id), again.summary);
    for (const view of [next, createHistory(db)]) {
      expect(await view.summaries()).toHaveLength(FULL_HANDS + EXTRA);
      expect((await view.summaries()).at(-1)).toEqual(again.summary);
      expect((await view.getHand(id))?.summary.net).toBe(-900);
    }
    // No older version is left behind in the storage either.
    const stored = (await db.all('summaries')).flatMap((row) => JSON.parse(row.text) as HandSummary[]);
    expect(stored).toHaveLength(FULL_HANDS + EXTRA);
    expect(stored.filter((hand) => hand.id === id)).toEqual([again.summary]);
    expect(await db.ids('hands')).not.toContain(rowOf(FULL_HANDS + EXTRA));
  });

  it('still updates the summary of a hand whose record is gone', async () => {
    await history.updateReview('hand-1', sampleReview('hand-1'), sampleSummary(1, { net: 42 }));
    expect((await createHistory(db).summaries())[0].net).toBe(42);
    expect(await history.getHand('hand-1')).toBeNull();
  });
});

it('is quick with 20,000 hands', async () => {
  const db = memoryDatabase();
  const decisions = [decision('good'), decision('best'), decision('mistake')];
  const list = Array.from({ length: 20_000 }, (_, n) => sampleSummary(n, { decisions }));
  await createHistory(db).restore(list, []);
  const history = createHistory(db);
  const start = performance.now();
  let beats = 0;
  const heart = setInterval(() => beats++);
  expect(await history.summaries()).toHaveLength(20_000);
  clearInterval(heart);
  const loaded = performance.now();
  await history.saveHand(sampleRecord(20_001));
  const saved = performance.now();
  for (let i = 0; i < 100; i++) await history.summaries();
  selectHands(await history.summaries(), 'mistakes');
  const listed = performance.now();
  // Everything else goes on while the list is read.
  expect(beats).toBeGreaterThan(2);
  // Generous limits, the machine may be busy: normal is 150, 5 and 2 ms.
  expect(loaded - start).toBeLessThan(2500);
  expect(saved - loaded).toBeLessThan(250);
  expect(listed - saved).toBeLessThan(250);
});
