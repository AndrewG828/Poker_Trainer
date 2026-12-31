import * as fc from 'fast-check';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HandSummary } from '@/coach/types';
import { FakeIndexedDb, FakeStorage, sampleRecord, sampleReview, sampleScript, sampleSession, sampleSummary } from './testing';

/** The whole store of one device, freshly loaded. */
async function visit() {
  vi.resetModules();
  const [backup, bank, table, history, settings, memory, storage] = await Promise.all([
    import('./backup'),
    import('./bankroll'),
    import('./session'),
    import('./history'),
    import('./settings'),
    import('./memory'),
    import('./storage'),
  ]);
  return { ...backup, ...bank, ...table, ...history, ...settings, ...memory, ...storage };
}
type App = Awaited<ReturnType<typeof visit>>;

/** What a screen has stored for itself. The store does not know what is in it. */
const DRILL = JSON.stringify({ v: 1, data: { view: 'drill', drill: { count: 12 } } });
const LAST_TABLE = JSON.stringify({ v: 1, data: { players: 3 } });

const STACKS = [130_000, 85_000, 85_000];
const between = sampleSession({ stacks: STACKS, hands: 1 });
const running = sampleSession({ stacks: STACKS, hands: 1, script: sampleScript('h', STACKS) });

/** Everything a device knows. */
const content = async (app: App) => ({
  settings: app.settings.get(),
  bankroll: app.bankroll.get(),
  worth: app.worthSeries.get(),
  table: app.savedSession.get(),
  memory: app.loadMemory(),
  ranges: app.localText.read('ranges'),
  lobby: app.localText.read('lobby'),
  hands: await app.summaries(),
  records: await Promise.all((await app.summaries()).map((hand) => app.getHand(hand.id))),
});

describe('backup', () => {
  let storage: FakeStorage;
  let database: FakeIndexedDb;
  const device = () => {
    storage = new FakeStorage();
    database = new FakeIndexedDb();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('indexedDB', database.factory);
  };

  /** A player in the middle of a hand, with a past. */
  async function usedDevice() {
    device();
    const app = await visit();
    app.buyIn(100_000);
    app.saveSession(sampleSession());
    app.saveSession(between);
    app.saveSession(running);
    app.changeSettings({ felt: 'midnight', volume: 0.3 });
    app.saveMemory('{"hero":[1,2,3]}');
    app.localText.write('ranges', DRILL);
    app.localText.write('lobby', LAST_TABLE);
    await app.saveHand(sampleRecord(1));
    await app.saveHand(sampleRecord(2, { practice: true }));
    await app.updateReview('hand-1', sampleReview('hand-1'), sampleRecord(1, { lossBb: 2.5 }).summary);
    return app;
  }

  beforeEach(device);

  it('moves everything to another device', async () => {
    const old = await usedDevice();
    const before = await content(old);
    const file = await old.exportAll();

    device();
    const app = await visit();
    await app.saveHand(sampleRecord(77));
    await app.importAll(file);
    expect(await content(app)).toEqual(before);
    expect(await content(await visit())).toEqual(before);
    // And the copy is as good as the original.
    const again = JSON.parse(await app.exportAll());
    expect({ ...again, savedAt: '' }).toEqual({ ...JSON.parse(file), savedAt: '' });
  });

  it('finds the hands without a review in a file of an older version, which did not mark them', async () => {
    const walk = { flags: { ...sampleSummary(3).flags, vpip: false, sawFlop: false } };
    const app = await usedDevice();
    await app.saveHand(sampleRecord(3, walk));
    const { hands, ...others } = JSON.parse(await app.exportAll());
    const file = JSON.stringify({ ...others, hands: hands.map(({ reviewed: _, ...hand }: HandSummary) => hand) });
    device();
    const next = await visit();
    expect(next.inspectBackup(file)).toMatchObject({ hands: 3, skipped: 0 });
    await next.importAll(file);
    expect((await next.summaries()).map(({ reviewed }) => reviewed)).toEqual([false, false, true]);
  });

  it.each([
    ['', /not a complete backup/],
    ['hello', /not a complete backup/],
    ['{"app":"poker-tra', /not a complete backup/],
    ['[]', /not a complete backup/],
    ['{"settings":{}}', /not a complete backup/],
    ['{"app":"chess","version":1}', /not a complete backup/],
    ['{"app":"poker-trainer","version":2}', /newer version/],
    ['{"app":"poker-trainer","version":1}', /damaged/],
    ['{"app":"poker-trainer","version":1,"hands":[],"records":[],"bankroll":{"balance":-5}}', /damaged/],
  ])('refuses %j with a clear message and changes nothing', async (file, message) => {
    const app = await usedDevice();
    const before = await content(app);
    expect(() => app.inspectBackup(file)).toThrow(message);
    await expect(app.importAll(file)).rejects.toThrow(message);
    await expect(app.importAll(file)).rejects.toMatchObject({ name: 'BackupError' });
    expect(await content(app)).toEqual(before);
  });

  it('tells what is in a file without touching anything', async () => {
    const app = await usedDevice();
    const file = await app.exportAll();
    const before = await content(app);
    const info = app.inspectBackup(file);
    expect(info).toEqual({ savedAt: expect.any(Number), worth: 1_030_000, hands: 2, skipped: 0 });
    expect(Math.abs(info.savedAt! - Date.now())).toBeLessThan(60_000);
    expect(app.inspectBackup(JSON.stringify({ ...JSON.parse(file), savedAt: 'once' })).savedAt).toBeNull();
    expect(await content(app)).toEqual(before);
  });

  it('knows a text that was cut off anywhere', async () => {
    const app = await usedDevice();
    const file = await app.exportAll();
    for (const share of [0, 0.1, 0.5, 0.9, 0.999]) expect(() => app.inspectBackup(file.slice(0, Math.floor(file.length * share)))).toThrow(/not a complete backup/);
  });

  it('has everything in it that is stored', async () => {
    const app = await usedDevice();
    app.localText.write('friends', '{"v":1,"data":{"key":"secret of this device"}}');
    expect([...storage.items.keys()].sort()).toEqual(app.KEYS.map((key) => `poker-trainer.${key}`).sort());
    const file = JSON.parse(await app.exportAll());
    expect(file).toMatchObject({ settings: { felt: 'midnight' }, memory: '{"hero":[1,2,3]}', ranges: JSON.parse(DRILL), lobby: JSON.parse(LAST_TABLE) });
    // Who this device is at a table with friends, and what only matters between its pages, stays here.
    expect(JSON.stringify(file)).not.toContain('secret of this device');
    expect(Object.keys(file.bankroll).sort()).toEqual(['balance', 'moving', 'reloaded', 'reloads', 'stake', 'table']);
  });

  it('changes nothing when the hands do not fit', async () => {
    const file = await (await usedDevice()).exportAll();
    device();
    const app = await visit();
    await app.saveHand(sampleRecord(77));
    const before = await content(app);
    database.faults = [new DOMException('Full.', 'QuotaExceededError')];
    await expect(app.importAll(file)).rejects.toThrow(/do not fit/);
    expect(await content(app)).toEqual(before);
  });

  it('tells a full disk from one that only fails at the moment', async () => {
    const app = await usedDevice();
    const file = await app.exportAll();
    const before = await content(app);
    database.faults = [new Error('lost'), new Error('lost')];
    await expect(app.importAll(file)).rejects.toThrow(/could not store the hands. Nothing was changed/);
    expect(await content(app)).toEqual(before);
    await app.importAll(file);
    expect(await app.summaries()).toHaveLength(2);
  });

  it('makes no backup without the hands', async () => {
    const app = await usedDevice();
    // The hands and their summaries are read separately, and each of them twice before it is given up.
    database.faults = Array.from({ length: 4 }, () => new Error('lost'));
    await expect(app.exportAll()).rejects.toMatchObject({ name: 'BackupError', message: expect.stringMatching(/could not be read/) });
    expect(JSON.parse(await app.exportAll()).hands).toHaveLength(2);
  });

  it('says what is missing when the hands fit and the money does not', async () => {
    const file = await (await usedDevice()).exportAll();
    device();
    const app = await visit();
    storage.capacity = 100;
    await expect(app.importAll(file)).rejects.toThrow(/hands were restored, but the money and the settings do not fit/);
    expect(await app.summaries()).toHaveLength(2);
  });

  it('works in memory where nothing can be stored', async () => {
    const old = await usedDevice();
    const before = await content(old);
    const file = await old.exportAll();
    device();
    storage.blocked = true;
    vi.stubGlobal('indexedDB', undefined);
    const app = await visit();
    await app.importAll(file);
    expect(await content(app)).toEqual(before);
    expect({ ...JSON.parse(await app.exportAll()), savedAt: '' }).toEqual({ ...JSON.parse(file), savedAt: '' });
  });

  it('leaves out damaged hands, counts them, and falls back to defaults for the rest', async () => {
    const data = JSON.parse(await (await usedDevice()).exportAll());
    data.hands[0] = { id: 'hand-1' };
    data.records[1].script.actions = 'none';
    data.records.push(null, { id: 'unknown' });
    data.settings = { felt: 'plaid' };
    data.bankroll.table = { players: 3 };
    data.worth = 'gone';
    data.memory = 5;
    data.ranges = 'gone';
    delete data.lobby;
    device();
    const app = await visit();
    app.saveMemory('old');
    app.localText.write('ranges', DRILL);
    app.localText.write('lobby', LAST_TABLE);
    const file = JSON.stringify(data);
    expect(app.inspectBackup(file)).toMatchObject({ hands: 1, skipped: 1 });
    await app.importAll(file);
    expect((await app.summaries()).map((hand) => hand.id)).toEqual(['hand-2']);
    expect(await app.getHand('hand-2')).toBeNull();
    expect(app.settings.get()).toEqual(app.DEFAULT_SETTINGS);
    // The table is lost, its chips are not.
    expect(app.savedSession.get()).toBeNull();
    expect(app.bankroll.get().balance).toBe(1_030_000);
    expect(app.worthSeries.get()).toHaveLength(1);
    expect([app.loadMemory(), app.localText.read('ranges'), app.localText.read('lobby')]).toEqual([null, null, null]);
  });

  it('takes a hand once that is in the file twice', async () => {
    const file = JSON.parse(await (await usedDevice()).exportAll());
    const later = { ...file.hands[0], time: file.hands[1].time + 1, net: 777 };
    const app = await visit();
    const twice = JSON.stringify({ ...file, hands: [...file.hands, later] });
    expect(app.inspectBackup(twice)).toMatchObject({ hands: 2, skipped: 1 });
    await app.importAll(twice);
    for (const next of [app, await visit()]) {
      expect((await next.summaries()).map(({ id, net }) => [id, net])).toEqual([['hand-2', file.hands[1].net], ['hand-1', 777]]);
    }
    const stored = [...database.tables.get('summaries')!.values()].flatMap(({ text }) => JSON.parse(text));
    expect(stored).toHaveLength(2);
  });

  it('survives any file', async () => {
    const app = await visit();
    const good = JSON.parse(await app.exportAll());
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...Object.keys(good)), fc.jsonValue(), async (key, junk) => {
        await app.importAll(JSON.stringify({ ...good, [key]: junk })).catch((error: unknown) => {
          expect(error).toBeInstanceOf(app.BackupError);
        });
        expect(app.settings.get()).toEqual(app.DEFAULT_SETTINGS);
        expect(app.totalWorth.get()).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 60 },
    );
  });

  it('starts over', async () => {
    const app = await usedDevice();
    await app.resetAll();
    // The table that was open may still save itself.
    app.saveSession(running);
    device();
    const fresh = await content(await visit());
    const worth = [{ ...fresh.worth[0], time: expect.any(Number) }];
    expect(await content(app)).toEqual({ ...fresh, worth });
  });

  it('starts over also where a newer version has stored something, and damaged things lie around', async () => {
    const app = await usedDevice();
    for (const key of app.KEYS) storage.setItem(`poker-trainer.${key}`, key === 'memory' ? '{' : JSON.stringify({ v: 9, data: { from: 'the future' } }));
    await app.resetAll();
    expect((await visit()).totalWorth.get()).toBe(app.START);
    for (const text of storage.items.values()) expect(text).toMatch(/^\{"v":1,/);
    expect([...storage.items.keys()].sort()).toEqual(['poker-trainer.settings', 'poker-trainer.wallet', 'poker-trainer.worth']);
  });

  it('makes the other pages load again, because they still show what was there before', async () => {
    const [first, second] = [await usedDevice(), await visit()];
    second.loadSession();
    const { isOutdated, closedElsewhere } = second.wallet;
    expect(isOutdated.get()).toBe(false);
    await first.importAll(await first.exportAll());
    // The other page hears of it with whatever it does next, and changes nothing any more.
    second.saveSession({ ...running, script: null, stacks: [500_000, 1, 1] });
    expect(isOutdated.get()).toBe(true);
    expect(closedElsewhere.get()).toBeNull();
    expect((await visit()).totalWorth.get()).toBe(1_030_000);
    expect((await visit()).wallet.isOutdated.get()).toBe(false);
  });

  it('says so when it could not start over', async () => {
    const app = await usedDevice();
    const before = await content(app);
    database.faults = [new Error('no'), new Error('no')];
    await expect(app.resetAll()).rejects.toThrow(/could not delete/);
    expect(await content(app)).toEqual(before);
  });
});
