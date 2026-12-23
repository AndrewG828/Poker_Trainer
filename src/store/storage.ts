/**
 * The only file that touches browser storage. Small values go to localStorage,
 * the hand history to IndexedDB. Both can be missing, full, blocked or broken
 * (private mode, sandboxed iframes, a full phone). Small values never throw: what
 * cannot be written stays with this page and is tried again. The database rejects
 * instead of waiting for ever, and the history keeps what it did not take.
 */
import { createStore, type Readable } from './createStore';
import { isInteger, isRecord } from './validate';

/* ------------------------------------------------------------------ */
/* Will it still be there tomorrow?                                    */
/* ------------------------------------------------------------------ */

export type Persistence = 'durable' | 'session';

const status = createStore<Persistence>('durable');
const failing = new Set<string>();

function report(part: 'text' | 'database', ok: boolean): void {
  if (ok) failing.delete(part);
  else failing.add(part);
  status.set(failing.size === 0 ? 'durable' : 'session');
}

/** 'session' means: something could not be stored and will be gone when the page closes. */
export const persistence = (): Persistence => status.get();
export const persistenceStatus: Readable<Persistence> = { get: status.get, subscribe: status.subscribe };

let asked = false;

/** Asks the browser once not to clear the app's data on its own. Firefox asks the player, so call it when there is something worth keeping. */
export async function keepData(): Promise<void> {
  if (asked) return;
  asked = true;
  try {
    if (!(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // Not offered here. The data is stored all the same, only without the promise.
  }
}

/* ------------------------------------------------------------------ */
/* Small values: localStorage                                          */
/* ------------------------------------------------------------------ */

const PREFIX = 'poker-trainer.';

/**
 * All small values there are. Nothing can be stored under another name, and `backup.ts` needs an answer for
 * every one of them, so whatever the app keeps is also in a backup, and gone after starting over.
 */
export const KEYS = ['wallet', 'worth', 'settings', 'memory', 'ranges', 'lobby'] as const;
export type Key = (typeof KEYS)[number];

export interface TextArea {
  read(key: Key): string | null;
  /** `mayReplace` looks at what is stored there now. When it says no, the text stays with this page, as if there were no room. */
  write(key: Key, text: string, mayReplace?: (stored: string | null) => boolean): void;
  remove(key: Key): void;
  /** For everybody but the owner of a value. The owner hears of it as if another page had changed it. Null removes it. */
  replace(key: Key, text: string | null): void;
  /** Calls back when somebody else may have changed the value. */
  watch(key: Key, listener: () => void): () => void;
}

interface Refused {
  /** Null stands for a value that could not be removed. */
  readonly value: string | null;
  readonly mayReplace: (stored: string | null) => boolean;
  /** What the browser holds in its place. */
  readonly instead: string | null;
}

export function createTextArea(storage: () => Storage, onHealth: (ok: boolean) => void = () => {}): TextArea {
  /** What could not be stored. Only this page knows it. */
  const refused = new Map<Key, Refused>();
  const owners = new Map<Key, Set<() => void>>();

  const attempt = <T>(work: (area: Storage) => T): { readonly result: T } | null => {
    try {
      return { result: work(storage()) };
    } catch {
      return null;
    }
  };

  const stored = (key: Key) => attempt((area) => area.getItem(PREFIX + key));

  const put = (key: Key, value: string | null, mayReplace: Refused['mayReplace']): boolean => {
    const before = stored(key);
    const isStored =
      before !== null &&
      mayReplace(before.result) &&
      attempt((area) => (value === null ? area.removeItem(PREFIX + key) : area.setItem(PREFIX + key, value))) !== null;
    if (isStored) refused.delete(key);
    else refused.set(key, { value, mayReplace, instead: before?.result ?? null });
    return isStored;
  };

  const read = (key: Key): string | null => {
    const found = stored(key);
    if (!found) onHealth(false);
    const text = found?.result ?? null;
    const own = refused.get(key);
    if (own && own.instead === text) return own.value;
    // Another page has stored something since, and the last one to write wins.
    if (refused.delete(key)) onHealth(refused.size === 0);
    return text;
  };

  const change = (key: Key, value: string | null, mayReplace: Refused['mayReplace'] = () => true) => {
    const isStored = put(key, value, mayReplace);
    // When one value fits, others that were refused before may fit now as well.
    const again = isStored ? [...refused].filter(([other, own]) => read(other) === own.value) : [];
    for (const [other, own] of again) put(other, own.value, own.mayReplace);
    onHealth(refused.size === 0);
  };

  return {
    read,
    write: change,
    remove: (key) => change(key, null),
    replace(key, text) {
      change(key, text);
      for (const listener of owners.get(key) ?? []) listener();
    },
    watch(key, listener) {
      const known = owners.get(key) ?? new Set<() => void>();
      owners.set(key, known.add(listener));
      if (typeof window === 'undefined') return () => known.delete(listener);
      // A null key means that everything was cleared.
      const onStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === PREFIX + key) listener();
      };
      // Safari does not tell a page that comes back from the back/forward cache what it has missed.
      const onVisible = () => {
        if (document.visibilityState === 'visible') listener();
      };
      window.addEventListener('storage', onStorage);
      document.addEventListener('visibilitychange', onVisible);
      return () => {
        known.delete(listener);
        window.removeEventListener('storage', onStorage);
        document.removeEventListener('visibilitychange', onVisible);
      };
    },
  };
}

export interface Slot<T> {
  /** Null when there is nothing, or nothing that can be used. The same object again as long as nothing changed. */
  read(): T | null;
  write(value: T): void;
  clear(): void;
  watch(listener: () => void): () => void;
}

export interface SlotOptions<T> {
  readonly key: Key;
  /** Raise it when the format changes and teach `parse` to read the older ones. */
  readonly version: number;
  /** Turns what was stored into a valid value, or null. `version` is the format it was written in. */
  readonly parse: (data: unknown, version: number) => T | null;
  readonly encode?: (value: T) => unknown;
}

/**
 * One value as JSON with its format version. Damaged and foreign data read as null.
 * What a newer version of the app has stored is never overwritten: this page goes on
 * in memory, and after the update everything is there again.
 */
export function createSlot<T>(area: TextArea, { key, version, parse, encode = (value) => value }: SlotOptions<T>): Slot<T> {
  let seen: { readonly text: string | null; readonly value: T | null } = { text: null, value: null };

  const decode = (text: string): T | null => {
    try {
      const stored: unknown = JSON.parse(text);
      return isRecord(stored) && isInteger(stored.v) && stored.v <= version ? parse(stored.data, stored.v) : null;
    } catch {
      return null;
    }
  };

  /** Looks at the first characters only: this runs with every write. */
  const isNewer = (text: string | null): boolean => Number(/^\{"v":(\d+)/.exec(text ?? '')?.[1]) > version;

  return {
    read() {
      const text = area.read(key);
      if (text !== seen.text) seen = { text, value: text === null ? null : decode(text) };
      return seen.value;
    },
    write(value) {
      const text = JSON.stringify({ v: version, data: encode(value) });
      seen = { text, value };
      area.write(key, text, (stored) => !isNewer(stored));
    },
    clear: () => area.remove(key),
    watch: (listener) => area.watch(key, listener),
  };
}

export const localText: TextArea = createTextArea(
  () => localStorage,
  (ok) => report('text', ok),
);

/* ------------------------------------------------------------------ */
/* Large values: IndexedDB                                             */
/* ------------------------------------------------------------------ */

/** Text reads back about ten times faster than the same data as objects, and goes into a backup as it is. */
export interface Row {
  readonly id: string;
  readonly text: string;
}

export type Change =
  | { readonly table: string; readonly put: Row }
  | { readonly table: string; readonly remove: string }
  | { readonly table: string; readonly clear: true }
  /** Reads and writes one row in one step, so that two tabs cannot overwrite each other. Null leaves it alone. */
  | { readonly table: string; readonly edit: string; readonly apply: (text: string | null) => string | null };

export interface Database {
  get(table: string, id: string): Promise<string | null>;
  all(table: string): Promise<readonly Row[]>;
  ids(table: string): Promise<readonly string[]>;
  /** All changes, in this order, or none. Rejects when they could not be stored. */
  write(changes: readonly Change[]): Promise<void>;
}

export interface DatabaseOptions {
  readonly name: string;
  readonly version: number;
  readonly tables: readonly string[];
  readonly factory?: () => IDBFactory;
  readonly onHealth?: (ok: boolean) => void;
  /** Longest wait for the database to open and for one request, in ms. */
  readonly openWithin?: number;
  readonly answerWithin?: number;
}

export function memoryDatabase(): Database {
  const tables = new Map<string, Map<string, string>>();
  const rows = (table: string) => {
    const known = tables.get(table) ?? new Map<string, string>();
    tables.set(table, known);
    return known;
  };
  return {
    get: async (table, id) => rows(table).get(id) ?? null,
    all: async (table) => [...rows(table)].map(([id, text]) => ({ id, text })),
    ids: async (table) => [...rows(table).keys()],
    async write(changes) {
      for (const change of changes) {
        const table = rows(change.table);
        if ('put' in change) table.set(change.put.id, change.put.text);
        else if ('remove' in change) table.delete(change.remove);
        else if ('clear' in change) table.clear();
        else {
          const text = change.apply(table.get(change.edit) ?? null);
          if (text !== null) table.set(change.edit, text);
        }
      }
    },
  };
}

/**
 * Opens on first use. A call that fails or takes too long rejects, has changed
 * nothing, and the next one starts afresh. Only where the page has no IndexedDB at
 * all, as in a sandboxed iframe, memory takes its place.
 */
export function openDatabase(options: DatabaseOptions): Database {
  const { onHealth = (ok) => report('database', ok) } = options;
  let chosen: Database | null = null;
  const choose = (): Database => {
    try {
      return indexedDatabase({ ...options, onHealth });
    } catch {
      onHealth(false);
      return memoryDatabase();
    }
  };
  const database = () => (chosen ??= choose());
  return {
    get: async (table, id) => database().get(table, id),
    all: async (table) => database().all(table),
    ids: async (table) => database().ids(table),
    write: async (changes) => database().write(changes),
  };
}

const tooSlow = (limit: number) => new Error(`The database did not answer within ${limit} ms.`);

function within<T>(limit: number, work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(tooSlow(limit)), limit);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** Throws at once when this page may not use IndexedDB. */
function openConnection(factory: IDBFactory, { name, version, tables }: DatabaseOptions): Promise<IDBDatabase> {
  const request = factory.open(name, version);
  return new Promise((resolve, reject) => {
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const table of tables) if (!db.objectStoreNames.contains(table)) db.createObjectStore(table, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transact<T>(
  db: IDBDatabase,
  tables: readonly string[],
  mode: IDBTransactionMode,
  limit: number,
  work: (tx: IDBTransaction) => IDBRequest<T> | null,
): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(tables, mode);
    const request = work(tx);
    const timer = setTimeout(() => {
      reject(tooSlow(limit));
      try {
        // What is reported as failed must not happen after all, once the database wakes up.
        tx.abort();
      } catch {
        // It was just being finished.
      }
    }, limit);
    tx.oncomplete = () => {
      clearTimeout(timer);
      resolve(request ? request.result : null);
    };
    tx.onabort = () => {
      clearTimeout(timer);
      reject(tx.error ?? new Error('The database gave up.'));
    };
  });
}

function issue(tx: IDBTransaction, changes: readonly Change[], from = 0): void {
  for (let i = from; i < changes.length; i++) {
    const change = changes[i];
    const table = tx.objectStore(change.table);
    if ('put' in change) table.put(change.put);
    else if ('remove' in change) table.delete(change.remove);
    else if ('clear' in change) table.clear();
    else {
      const found = table.get(change.edit) as IDBRequest<Row | undefined>;
      found.onsuccess = () => {
        const text = change.apply(found.result?.text ?? null);
        if (text !== null) table.put({ id: change.edit, text });
        // Only now, so that a second edit of the same row sees this one.
        issue(tx, changes, i + 1);
      };
      return;
    }
  }
}

/** Throws at once when this page may not use IndexedDB. */
function indexedDatabase(options: DatabaseOptions & { readonly onHealth: (ok: boolean) => void }): Database {
  const { factory = () => indexedDB, onHealth, openWithin = 3000, answerWithin = 5000 } = options;
  let connection: Promise<IDBDatabase> | null = null;

  const troubles = new Set<'opening' | 'writing'>();
  const note = (what: 'opening' | 'writing', ok: boolean) => {
    if (ok) troubles.delete(what);
    else troubles.add(what);
    onHealth(troubles.size === 0);
  };

  const connect = () => {
    if (connection) return connection;
    const opening = openConnection(factory(), options);
    connection = within(openWithin, opening).then(
      (db) => {
        note('opening', true);
        // Another tab wants to upgrade the database and cannot while this one holds it.
        db.onversionchange = () => db.close();
        return db;
      },
      (error: unknown) => {
        note('opening', false);
        opening.then((late) => late.close(), () => {});
        throw error;
      },
    );
    return connection;
  };

  /** One more try on a fresh connection: iOS drops the old one while the app is in the background. */
  const run = async <T>(
    tables: readonly string[],
    mode: IDBTransactionMode,
    limit: number,
    work: (tx: IDBTransaction) => IDBRequest<T> | null,
  ): Promise<T | null> => {
    const used = connect();
    try {
      return await transact(await used, tables, mode, limit, work);
    } catch (error) {
      if (error instanceof Error && error.name === 'QuotaExceededError') throw error;
      if (connection === used) connection = null;
      used.then((stale) => stale.close(), () => {});
      return transact(await connect(), tables, mode, limit, work);
    }
  };

  const read = <T>(table: string, work: (rows: IDBObjectStore) => IDBRequest<T>) =>
    run([table], 'readonly', answerWithin, (tx) => work(tx.objectStore(table)));

  connect().catch(() => {
    // Whoever needs it hears about it.
  });
  return {
    get: async (table, id) => (await read<Row | undefined>(table, (rows) => rows.get(id)))?.text ?? null,
    all: async (table) => (await read<Row[]>(table, (rows) => rows.getAll())) ?? [],
    ids: async (table) => (await read(table, (rows) => rows.getAllKeys() as IDBRequest<string[]>)) ?? [],
    async write(changes) {
      const tables = [...new Set(changes.map((change) => change.table))];
      // Restoring a backup writes a thousand rows and more, which may take a slow phone longer.
      const limit = answerWithin + 10 * changes.length;
      try {
        await run(tables, 'readwrite', limit, (tx) => {
          issue(tx, changes);
          return null;
        });
        note('writing', true);
      } catch (error) {
        note('writing', false);
        throw error;
      }
    },
  };
}
