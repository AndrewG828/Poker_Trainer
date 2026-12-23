import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSlot, createTextArea, memoryDatabase, openDatabase, type Database } from './storage';
import { FakeIndexedDb, FakeStorage, sampleRecord } from './testing';

describe('text area', () => {
  let storage: FakeStorage;
  let health: boolean[];
  const area = () => createTextArea(() => storage, (ok) => health.push(ok));

  beforeEach(() => {
    storage = new FakeStorage();
    health = [];
  });

  it('writes, reads and removes under its own prefix', () => {
    const text = area();
    text.write('settings', 'x');
    expect([...storage.items.keys()]).toEqual(['poker-trainer.settings']);
    expect(text.read('settings')).toBe('x');
    text.remove('settings');
    expect(text.read('settings')).toBeNull();
    expect(health.every(Boolean)).toBe(true);
  });

  it('keeps the newest value in memory when the storage is full, and recovers later', () => {
    const text = area();
    text.write('lobby', 'old');
    storage.capacity = 30;
    text.write('lobby', 'a much longer value than before');
    expect(health.at(-1)).toBe(false);
    expect(text.read('lobby')).toBe('a much longer value than before');
    // What is stored is still the last value that fitted: a reload sees that one, not half of the new one.
    expect(area().read('lobby')).toBe('old');
    storage.capacity = Infinity;
    text.write('lobby', 'newer');
    expect(health.at(-1)).toBe(true);
    expect(area().read('lobby')).toBe('newer');
  });

  it('gives way to what another page stored after a value did not fit', () => {
    const text = area();
    text.write('lobby', 'old');
    storage.capacity = 0;
    text.write('lobby', 'mine');
    text.write('worth', 'mine too');
    expect(text.read('lobby')).toBe('mine');
    storage.capacity = Infinity;
    area().write('lobby', 'theirs');
    expect(text.read('lobby')).toBe('theirs');
    expect(text.read('worth')).toBe('mine too');
    expect(health.at(-1)).toBe(false);
    area().write('worth', 'theirs');
    expect(text.read('worth')).toBe('theirs');
    expect(health.at(-1)).toBe(true);
  });

  it('stores what was refused as soon as anything else fits', () => {
    const text = area();
    text.write('lobby', 'old');
    storage.capacity = 60;
    text.write('lobby', 'a value that is too long for the little room there is');
    text.write('worth', 'the same, this one does not fit either');
    text.write('memory', 'fits');
    expect(health.at(-1)).toBe(false);
    storage.capacity = Infinity;
    // Another page was faster with this one.
    area().write('worth', 'theirs');
    text.write('memory', 'again');
    expect(health.at(-1)).toBe(true);
    expect(area().read('lobby')).toMatch(/^a value/);
    expect(area().read('worth')).toBe('theirs');
  });

  it('asks before it replaces something, every time', () => {
    const text = area();
    text.write('lobby', 'precious');
    text.write('lobby', 'mine', (stored) => stored !== 'precious');
    text.write('worth', 'fits');
    expect(text.read('lobby')).toBe('mine');
    expect(area().read('lobby')).toBe('precious');
    expect(health.at(-1)).toBe(false);
    text.remove('lobby');
    expect(area().read('lobby')).toBeNull();
    expect(health.at(-1)).toBe(true);
  });

  it('is only healthy again when every value is stored', () => {
    const text = area();
    storage.capacity = 25;
    text.write('lobby', 'too long for this storage');
    text.write('worth', 'fits');
    expect(health).toEqual([false, false]);
    storage.capacity = Infinity;
    text.write('lobby', 'now it fits');
    expect(health.at(-1)).toBe(true);
  });

  it('tells the owner of a value when somebody else replaces it', () => {
    const text = area();
    const heard: (string | null)[] = [];
    const stop = text.watch('lobby', () => heard.push(text.read('lobby')));
    text.watch('worth', () => heard.push('not this one'));
    text.write('lobby', 'my own');
    text.replace('lobby', 'from a backup');
    text.replace('lobby', null);
    stop();
    text.replace('lobby', 'later');
    expect(heard).toEqual(['from a backup', null]);
    expect(area().read('lobby')).toBe('later');
  });

  it('works in memory when storage is blocked', () => {
    storage.blocked = true;
    const text = area();
    expect(text.read('lobby')).toBeNull();
    expect(health.at(-1)).toBe(false);
    text.write('lobby', '1');
    expect(text.read('lobby')).toBe('1');
    text.remove('lobby');
    expect(text.read('lobby')).toBeNull();
  });

  it('works when the storage object itself cannot be reached', () => {
    const text = createTextArea(() => {
      throw new DOMException('no', 'SecurityError');
    });
    text.write('lobby', '1');
    expect(text.read('lobby')).toBe('1');
    const none = createTextArea(() => null as unknown as Storage);
    none.write('lobby', '2');
    expect(none.read('lobby')).toBe('2');
  });
});

describe('slot', () => {
  const storage = new FakeStorage();
  const text = createTextArea(() => storage);
  const slot = createSlot<number>(text, {
    key: 'ranges',
    version: 2,
    parse: (data, version) => (typeof data !== 'number' ? null : version === 1 ? data * 100 : data),
  });

  it('round-trips with its version', () => {
    slot.write(5);
    expect(storage.items.get('poker-trainer.ranges')).toBe('{"v":2,"data":5}');
    expect(slot.read()).toBe(5);
    slot.clear();
    expect(slot.read()).toBeNull();
  });

  it('hands older formats to the parser', () => {
    text.write('ranges', '{"v":1,"data":5}');
    expect(slot.read()).toBe(500);
  });

  it.each(['', '{', 'null', '7', '[]', '{}', '{"v":"2","data":5}', '{"v":2}', '{"v":2,"data":"5"}', 'undefined'])(
    'reads %j as nothing',
    (damaged) => {
      text.write('ranges', damaged);
      expect(slot.read()).toBeNull();
    },
  );

  it('never overwrites what a newer version of the app has stored', () => {
    const newer = '{"v":3,"data":{"from":"tomorrow"}}';
    text.write('ranges', newer);
    const old = createSlot<number>(createTextArea(() => storage), { key: 'ranges', version: 2, parse: () => 1 });
    expect(old.read()).toBeNull();
    for (const value of [5, 6]) {
      old.write(value);
      expect(old.read()).toBe(value);
      expect(storage.items.get('poker-trainer.ranges')).toBe(newer);
    }
    // Also when the newer version starts in another tab while this one is open.
    const open = createSlot<number>(createTextArea(() => storage), { key: 'ranges', version: 2, parse: (data) => data as number });
    text.write('ranges', '{"v":2,"data":5}');
    expect(open.read()).toBe(5);
    text.write('ranges', newer);
    open.write(7);
    expect(open.read()).toBe(7);
    expect(storage.items.get('poker-trainer.ranges')).toBe(newer);
  });

  it('survives a parser that throws', () => {
    const fragile = createSlot<string>(text, { key: 'ranges', version: 1, parse: (data) => (data as { a: { b: string } }).a.b });
    text.write('ranges', '{"v":1,"data":{}}');
    expect(fragile.read()).toBeNull();
  });
});

function behavesLikeADatabase(create: () => Database) {
  it('stores rows and gives them back in the order of their ids', async () => {
    const db = create();
    await db.write([
      { table: 'a', put: { id: '1', text: 'one' } },
      { table: 'a', put: { id: '2', text: 'two' } },
      { table: 'b', put: { id: '1', text: 'other' } },
    ]);
    expect(await db.get('a', '1')).toBe('one');
    expect(await db.get('a', '3')).toBeNull();
    expect(await db.all('a')).toEqual([
      { id: '1', text: 'one' },
      { id: '2', text: 'two' },
    ]);
    expect(await db.ids('b')).toEqual(['1']);
  });

  it('applies changes in order, edits of the same row included', async () => {
    const db = create();
    const add = (letter: string) => ({ table: 'a', edit: 'row', apply: (text: string | null) => (text ?? '') + letter });
    await db.write([add('x'), add('y'), { table: 'a', put: { id: 'gone', text: '' } }, { table: 'a', remove: 'gone' }, add('z')]);
    expect(await db.all('a')).toEqual([{ id: 'row', text: 'xyz' }]);
    await db.write([{ table: 'a', clear: true }, add('n')]);
    expect(await db.get('a', 'row')).toBe('n');
  });

  it('leaves a row alone when an edit returns null', async () => {
    const db = create();
    await db.write([{ table: 'a', edit: 'missing', apply: () => null }]);
    expect(await db.ids('a')).toEqual([]);
    await db.write([{ table: 'a', put: { id: 'r', text: 'keep' } }, { table: 'a', edit: 'r', apply: () => null }]);
    expect(await db.get('a', 'r')).toBe('keep');
  });
}

describe('memory database', () => behavesLikeADatabase(memoryDatabase));

describe('database', () => {
  let fake: FakeIndexedDb;
  let health: boolean[];
  const open = (changes: { openWithin?: number; answerWithin?: number; factory?: () => IDBFactory } = {}) =>
    openDatabase({ name: 't', version: 1, tables: ['a', 'b'], factory: () => fake.factory, onHealth: (ok) => health.push(ok), ...changes });

  beforeEach(() => {
    fake = new FakeIndexedDb();
    health = [];
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  behavesLikeADatabase(() => {
    fake = new FakeIndexedDb();
    return open();
  });

  it('keeps its rows for the next visit', async () => {
    await open().write([{ table: 'a', put: { id: '1', text: 'one' } }]);
    expect(await open().get('a', '1')).toBe('one');
    expect(health).not.toContain(false);
  });

  it('stores all changes or none', async () => {
    const db = open();
    await db.write([{ table: 'a', put: { id: '1', text: 'one' } }]);
    const broken = db.write([
      { table: 'a', put: { id: '2', text: 'two' } },
      {
        table: 'b',
        edit: 'x',
        apply: () => {
          throw new Error('broken edit');
        },
      },
    ]);
    await expect(broken).rejects.toThrow('broken edit');
    expect(await db.ids('a')).toEqual(['1']);
    expect(health.at(-1)).toBe(false);
  });

  it.each([
    ['there is no IndexedDB', () => undefined as unknown as IDBFactory],
    [
      'reaching for it throws',
      () => {
        throw new DOMException('denied', 'SecurityError');
      },
    ],
    [
      'opening throws, as in a sandboxed iframe',
      () =>
        ({
          open: () => {
            throw new DOMException('denied', 'SecurityError');
          },
        }) as unknown as IDBFactory,
    ],
  ])('works in memory when %s', async (_, factory) => {
    const db = open({ factory });
    await db.write([{ table: 'a', put: { id: '1', text: 'one' } }]);
    expect(await db.get('a', '1')).toBe('one');
    expect(health).toEqual([false]);
  });

  it('says so when it does not open, and works again as soon as it does', async () => {
    await open().write([{ table: 'a', put: { id: '1', text: 'one' } }]);
    fake.opening = 'refuses';
    const db = open();
    await expect(db.get('a', '1')).rejects.toThrow('refused');
    expect(health.at(-1)).toBe(false);
    await expect(db.write([{ table: 'a', clear: true }])).rejects.toThrow('refused');
    fake.opening = 'works';
    expect(await db.get('a', '1')).toBe('one');
    // A refused change is still missing.
    expect(health.at(-1)).toBe(false);
    await db.write([{ table: 'a', put: { id: '2', text: 'two' } }]);
    expect(health.at(-1)).toBe(true);
  });

  it('gives up on an opening that never ends, and closes the connection if it comes late', async () => {
    vi.useFakeTimers();
    fake.opening = 'hangs';
    const db = open({ openWithin: 3000 });
    const stuck = expect(db.ids('a')).rejects.toThrow('within 3000 ms');
    await vi.advanceTimersByTimeAsync(6000);
    await stuck;
    fake.opening = 'works';
    const ids = db.ids('a');
    await vi.advanceTimersByTimeAsync(10);
    expect(await ids).toEqual([]);
    expect(health.at(-1)).toBe(true);

    const late = { close: vi.fn() };
    const requests: { result: object; onsuccess: (() => void) | null }[] = [];
    const slow = {
      open: () => {
        requests.push({ result: late, onsuccess: null });
        return requests.at(-1);
      },
    } as unknown as IDBFactory;
    const tooLate = expect(open({ factory: () => slow }).ids('a')).rejects.toThrow('within 3000 ms');
    await vi.advanceTimersByTimeAsync(6000);
    await tooLate;
    for (const request of requests) request.onsuccess?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(late.close).toHaveBeenCalledTimes(2);
  });

  it('what it reported as failed does not happen after all when the database wakes up', async () => {
    vi.useFakeTimers();
    const db = open({ answerWithin: 5000 });
    const write = db.write([{ table: 'a', put: { id: '1', text: 'one' } }]);
    await vi.advanceTimersByTimeAsync(10);
    await write;
    fake.faults = [8000, 8000];
    const slow = expect(db.write([{ table: 'a', clear: true }])).rejects.toThrow('did not answer');
    await vi.advanceTimersByTimeAsync(60_000);
    await slow;
    const rows = open().get('a', '1');
    await vi.advanceTimersByTimeAsync(10);
    expect(await rows).toBe('one');
  });

  it('reconnects when the connection was lost in the background', async () => {
    const db = open();
    await db.write([{ table: 'a', put: { id: '1', text: 'one' } }]);
    fake.connections[0].kill();
    expect(await db.get('a', '1')).toBe('one');
    expect(fake.opened).toBe(2);
    fake.connections[1].kill();
    expect(await db.get('a', '1')).toBe('one');
    expect(fake.opened).toBe(3);
  });

  it('two requests that fail together share the new connection', async () => {
    const db = open();
    await db.write([{ table: 'a', put: { id: '1', text: 'one' } }]);
    fake.connections[0].kill();
    expect(await Promise.all([db.get('a', '1'), db.ids('a'), db.all('b')])).toEqual(['one', ['1'], []]);
    expect(fake.opened).toBe(2);
  });

  it('makes room when another tab upgrades the database', async () => {
    const db = open();
    await db.ids('a');
    fake.connections[0].onversionchange?.();
    expect(fake.closed).toBe(1);
    expect(await db.ids('a')).toEqual([]);
    expect(fake.opened).toBe(2);
  });

  it('gives up on a request that never answers', async () => {
    vi.useFakeTimers();
    const db = open({ answerWithin: 5000 });
    const first = db.ids('a');
    await vi.advanceTimersByTimeAsync(10);
    expect(await first).toEqual([]);
    fake.faults = ['hang', 'hang'];
    const stuck = expect(db.ids('a')).rejects.toThrow('within 5000 ms');
    await vi.advanceTimersByTimeAsync(10_100);
    await stuck;
    // A connection that is given up must not stand in the way of other tabs.
    expect([fake.opened, fake.closed]).toEqual([2, 1]);
    fake.faults = ['hang'];
    const second = db.ids('a');
    await vi.advanceTimersByTimeAsync(5100);
    expect(await second).toEqual([]);
  });

  it('gives a whole backup more time than a single hand', async () => {
    vi.useFakeTimers();
    const db = open({ answerWithin: 5000 });
    const ready = db.ids('a');
    await vi.advanceTimersByTimeAsync(10);
    await ready;
    fake.faults = [9000, 9000];
    const rows = Array.from({ length: 1000 }, (_, n) => ({ table: 'a', put: { id: String(n), text: '' } }));
    const write = db.write(rows);
    await vi.advanceTimersByTimeAsync(9010);
    await write;
    expect(fake.tables.get('a')!.size).toBe(1000);
  });

  it('reports a full disk at once and does not lose what was there', async () => {
    const db = open();
    await db.write([{ table: 'a', put: { id: '1', text: 'one' } }]);
    fake.faults = [new DOMException('Full.', 'QuotaExceededError')];
    await expect(db.write([{ table: 'a', put: { id: '2', text: 'two' } }])).rejects.toMatchObject({ name: 'QuotaExceededError' });
    expect(fake.opened).toBe(1);
    expect(health.at(-1)).toBe(false);
    expect(await db.ids('a')).toEqual(['1']);
    await db.write([{ table: 'a', put: { id: '2', text: 'two' } }]);
    expect(health.at(-1)).toBe(true);
  });
});

describe('asking the browser to keep the data', () => {
  const persist = vi.fn(async () => true);
  /** Nobody waits for the request, so it may come a little later. */
  const aMoment = () => new Promise((resolve) => setTimeout(resolve, 10));
  let persisted = false;
  const load = async () => {
    vi.resetModules();
    const [storage, history] = await Promise.all([import('./storage'), import('./history')]);
    return { ...storage, ...history };
  };

  beforeEach(() => {
    persist.mockClear();
    persisted = false;
    vi.stubGlobal('navigator', { storage: { persisted: async () => persisted, persist } });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('happens once', async () => {
    const { keepData } = await load();
    await Promise.all([keepData(), keepData()]);
    await keepData();
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('is not needed when it was granted before', async () => {
    persisted = true;
    await (await load()).keepData();
    expect(persist).not.toHaveBeenCalled();
  });

  it('is skipped where the browser does not know it', async () => {
    vi.stubGlobal('navigator', {});
    await expect((await load()).keepData()).resolves.toBeUndefined();
  });

  it('is pointless where nothing can be stored', async () => {
    vi.stubGlobal('indexedDB', undefined);
    await (await load()).saveHand(sampleRecord(1));
    await aMoment();
    expect(persist).not.toHaveBeenCalled();
  });

  it('a setting that fits does not hide a hand that does not', async () => {
    const database = new FakeIndexedDb();
    vi.stubGlobal('indexedDB', database.factory);
    vi.stubGlobal('localStorage', new FakeStorage());
    const { summaries, saveHand, persistence, localText } = await load();
    await summaries();
    database.faults = [new DOMException('Full.', 'QuotaExceededError')];
    await saveHand(sampleRecord(1));
    expect(persistence()).toBe('session');
    localText.write('settings', 'x');
    expect(persistence()).toBe('session');
    await saveHand(sampleRecord(2));
  });

  it('waits for the first hand that was really stored', async () => {
    const database = new FakeIndexedDb();
    vi.stubGlobal('indexedDB', database.factory);
    const { summaries, saveHand } = await load();
    await summaries();
    database.faults = [new DOMException('Full.', 'QuotaExceededError')];
    await saveHand(sampleRecord(1));
    await aMoment();
    expect(persist).not.toHaveBeenCalled();

    const next = await load();
    await next.saveHand(sampleRecord(1));
    await next.saveHand(sampleRecord(2));
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(1));
  });
});
