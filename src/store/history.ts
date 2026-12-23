/**
 * Every finished hand. Its summary stays for ever and feeds the statistics; the
 * full hand (cards, actions, review) is kept for the latest 1,000.
 *
 * Summaries are stored in pages of about 100, because loading 20,000 single
 * rows takes seconds and 200 pages take a fraction of one. The list is loaded
 * once and then kept in memory.
 */
import type { HandReview, HandSummary } from '@/coach/types';
import { createStore } from './createStore';
import { keepData, openDatabase, persistence, type Change, type Database, type Row } from './storage';
import type { HandRecord } from './types';
import { isBot, isRecord, isReview, isScript, isSummary } from './validate';

export const FULL_HANDS = 1000;
/** From this many big blinds won or lost a hand counts as big. */
export const BIG_HAND_BB = 20;

const PAGE_SIZE = 100;
const PAGES = 'summaries';
const RECORDS = 'hands';
/** After a failure the database is left alone for this long, then everything is tried again. */
const RETRY_AFTER = 60_000;
/** Longest piece of work in one go, in ms. A long list takes a phone most of a second, and no animation may stop for it. */
const STEP = 8;

/* ---- lists ---- */

export type HandFilter = 'all' | 'mistakes' | 'big' | 'practice';

export interface HandQuery {
  readonly limit?: number;
  /** Only hands from before this time. For the next page, pass the time of the last hand of this one. */
  readonly before?: number;
  readonly filter?: HandFilter;
}

const FILTERS: Readonly<Record<HandFilter, (hand: HandSummary) => boolean>> = {
  /** Every hand that counts. Practice has a filter of its own. */
  all: (hand) => !hand.practice,
  mistakes: (hand) => !hand.practice && hand.decisions.some(({ grade }) => grade === 'mistake' || grade === 'blunder'),
  big: (hand) => !hand.practice && Math.abs(hand.net) >= BIG_HAND_BB * hand.bb,
  practice: (hand) => hand.practice,
};

/** Newest first. `hands` is the full list, oldest first. */
export function selectHands(
  hands: readonly HandSummary[],
  { limit = Infinity, before = Infinity, filter = 'all' }: HandQuery = {},
): readonly HandSummary[] {
  const found: HandSummary[] = [];
  for (let i = hands.length - 1; i >= 0; i--) {
    const hand = hands[i];
    if (hand.time >= before || !FILTERS[filter](hand)) continue;
    // Hands of the same millisecond stay on one page, otherwise `before` would skip some of them.
    if (found.length >= limit && hand.time !== found.at(-1)?.time) break;
    found.push(hand);
  }
  return found;
}

/* ---- which hand is which ---- */

/**
 * Different hands can come with the same id: a table that is open on two pages deals a hand number 7 on each of them,
 * and one that came back older than its hands deals them anew. What tells them apart is the moment they ended. It is
 * part of the name a hand is stored under, so that no hand can ever take the place of another one.
 */
function nameOf({ id, time }: HandSummary): string {
  const end = `.${Math.round(time).toString(36)}`;
  return id.endsWith(end) ? id : id + end;
}

const isSame = (a: HandSummary, b: HandSummary): boolean => a.time === b.time && nameOf(a) === nameOf(b);

/** In a list every id is there once. The latest hand keeps it, because that is the one the table asks for, and the others go by their names. */
function toldApart(hands: readonly HandSummary[]): readonly HandSummary[] {
  const latest = new Map(hands.map((hand) => [hand.id, hand]));
  return latest.size === hands.length ? hands : hands.map((hand) => (latest.get(hand.id) === hand ? hand : { ...hand, id: nameOf(hand) }));
}

/* ---- storage format ---- */

/** Four decimals are plenty, and make a stored review three times smaller. */
const tidy = (_: string, value: unknown): unknown => {
  if (typeof value !== 'number' || Number.isInteger(value)) return value;
  return Number.isFinite(value) ? Math.round(value * 1e4) / 1e4 : 0;
};

const encodeRecord = ({ summary, script, bots, review }: HandRecord): Row => ({
  id: nameOf(summary),
  text: JSON.stringify({ script, bots, review }, tidy),
});

/** The full hand without its summary. A damaged review is dropped, the hand itself can still be shown. */
export function decodeRecord(data: unknown): Omit<HandRecord, 'summary'> | null {
  if (!isRecord(data) || !isScript(data.script)) return null;
  const bots = Array.isArray(data.bots) ? data.bots.filter(isBot) : [];
  return { script: data.script, bots, review: isReview(data.review) ? data.review : null };
}

function parseJson(text: string | null): unknown {
  try {
    return text === null ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

const pageId = (page: number) => `p${String(page).padStart(6, '0')}`;

/** Lets everything else go first. A timer would do that too, but in a tab in the background it takes a second. */
const nextTask = (): Promise<void> =>
  new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });

const parsePage = (text: string | null): readonly unknown[] => {
  const data = parseJson(text);
  return Array.isArray(data) ? data : [];
};

/** The other hands of a page. Entries this version does not understand are carried along. */
const without = (hand: HandSummary, text: string | null): readonly unknown[] =>
  parsePage(text).filter((other) => !isRecord(other) || other.time !== hand.time || !isSummary(other) || !isSame(other, hand));

const putSummary = (hand: HandSummary) => (text: string | null) => JSON.stringify([...without(hand, text), hand], tidy);
const dropSummary = (hand: HandSummary) => (text: string | null) => JSON.stringify(without(hand, text));

const putReview = (review: HandReview) => (text: string | null) => {
  const record = parseJson(text);
  return isRecord(record) ? JSON.stringify({ ...record, review }, tidy) : null;
};

const byTime = (a: HandSummary, b: HandSummary) => a.time - b.time;

/* ---- the history ---- */

interface Page {
  readonly page: number;
  readonly hands: readonly HandSummary[];
}

/**
 * The list lives in memory and changes at once. The disk follows behind, one step
 * after the other, so that nobody ever waits for it to see a hand.
 */
export function createHistory(db: Database) {
  /** Oldest first, null until loaded. */
  const hands = createStore<readonly HandSummary[] | null>(null);
  /** As they were when the list was loaded. */
  let pages: readonly Page[] = [];
  /** Where the hands went that were saved since, by their names. */
  const added = new Map<string, number>();
  let lastPage = { page: 0, size: 0 };
  /** The rows of the full records that are kept, by the name of the hand and in the order they were saved. The clock may be wrong, this order is not. */
  let full = new Map<string, string>();

  /** What the list has and the disk does not have yet, in order. */
  let unsaved: readonly Change[] = [];
  /** The list has everything the disk has. */
  let isComplete = false;
  let isResting = false;
  let alarm: ReturnType<typeof setTimeout> | null = null;

  /** Which of the rows belongs to which hand. The latest hands have them, so the search starts there. */
  const matched = (stored: readonly HandSummary[], rows: readonly string[]): Map<string, string> => {
    const others = new Set(rows);
    const found: [string, string][] = [];
    for (let i = stored.length - 1; i >= 0 && others.size > 0; i--) {
      const name = nameOf(stored[i]);
      // Older versions have stored the record under the id alone.
      const row = [name, stored[i].id].find((key) => others.delete(key));
      if (row !== undefined) found.push([name, row]);
    }
    // Records without a hand come first: they are the first to go.
    return new Map([...[...others].map((row): [string, string] => [row, row]), ...found.reverse()]);
  };

  /** Takes over what is on the disk and puts on top what only this page has. */
  const adopt = (stored: readonly Page[], rows: readonly string[], own: readonly HandSummary[] = []) => {
    pages = stored;
    const last = stored.at(-1);
    lastPage = last ? { page: last.page, size: last.hands.length } : { page: 0, size: 0 };

    const all = stored.flatMap((entry) => entry.hands);
    const isOwn = new Set(own.map(nameOf));
    const known = matched(all, rows);
    for (const [name, row] of full) {
      if (!isOwn.has(name)) continue;
      known.delete(name);
      known.set(name, row);
    }
    full = known;
    const others = isOwn.size > 0 ? all.filter((hand) => !isOwn.has(nameOf(hand))) : all;
    hands.set(toldApart([...others, ...own].sort(byTime)));
    isComplete = true;
  };

  /** Reads the disk, with everything other tabs have stored or deleted since the last time. */
  const load = async () => {
    const [stored, rows] = await Promise.all([db.all(PAGES), db.ids(RECORDS)]);
    const read: Page[] = [];
    let started = performance.now();
    for (const { id, text } of stored) {
      read.push({ page: Number(id.slice(1)), hands: parsePage(text).filter(isSummary) });
      if (performance.now() - started < STEP) continue;
      await nextTask();
      started = performance.now();
    }
    adopt(read, rows, unsaved.length > 0 ? (hands.get() ?? []) : []);
  };

  const tryAgainLater = () => {
    alarm ??= setTimeout(() => {
      alarm = null;
      isResting = false;
      void settle();
    }, RETRY_AFTER);
  };

  let disk: Promise<unknown> = Promise.resolve();
  const onDisk = <T>(job: () => Promise<T>): Promise<T> => {
    const result = disk.then(job);
    disk = result.catch(() => {});
    return result;
  };

  /** Brings the disk up to date, and the list if it could not be read before. Never fails. */
  const settle = (): Promise<void> =>
    onDisk(async () => {
      if (isResting) return;
      const waiting = unsaved;
      try {
        if (waiting.length > 0) await db.write(waiting);
      } catch {
        isResting = true;
        tryAgainLater();
        return;
      }
      unsaved = unsaved.slice(waiting.length);
      if (waiting.length > 0 && persistence() === 'durable') void keepData();
      if (!isComplete) await load().catch(tryAgainLater);
    });

  let ready: Promise<unknown> | null = null;
  /** Runs once the list is loaded, in the order of the calls. */
  const inTurn = <T>(job: () => T | Promise<T>): Promise<T> => {
    ready ??= load().catch(() => {
      hands.set([]);
      tryAgainLater();
    });
    return ready.then(job);
  };

  /** Changes everything or nothing. Whatever is called later waits for it. */
  const replace = (next: readonly Page[], records: readonly HandRecord[]): Promise<void> => {
    const done = inTurn(() =>
      onDisk(async () => {
        await db.write([
          { table: PAGES, clear: true },
          { table: RECORDS, clear: true },
          ...next.map(({ page, hands: some }) => ({ table: PAGES, put: { id: pageId(page), text: JSON.stringify(some, tidy) } })),
          ...records.map((record) => ({ table: RECORDS, put: encodeRecord(record) })),
        ]);
        isResting = false;
        unsaved = [];
        added.clear();
        adopt(next, records.map(({ summary }) => nameOf(summary)));
      }),
    );
    ready = done.catch(() => {});
    return done;
  };

  const change = (...changes: readonly Change[]): Promise<void> => {
    unsaved = [...unsaved, ...changes];
    return settle();
  };

  const find = (id: string): HandSummary | undefined => hands.get()?.find((hand) => hand.id === id);

  /** Puts a hand in its place in the list. `rival` is what has its id so far: an older version of it, or another hand. */
  const insert = (hand: HandSummary, rival: HandSummary | undefined) => {
    const list = hands.get()!;
    const others = rival ? list.filter((other) => !isSame(other, hand)).map((other) => (other === rival ? { ...other, id: nameOf(other) } : other)) : list;
    hands.set(others.toSpliced(others.findLastIndex((other) => other.time <= hand.time) + 1, 0, hand));
  };

  const pageOf = (hand: HandSummary): number | undefined =>
    added.get(nameOf(hand)) ?? pages.find((entry) => entry.hands.some((other) => isSame(other, hand)))?.page;

  /** The page for a new hand. */
  const nextPage = (hand: HandSummary): number => {
    if (lastPage.size >= PAGE_SIZE) lastPage = { page: lastPage.page + 1, size: 0 };
    lastPage = { page: lastPage.page, size: lastPage.size + 1 };
    added.set(nameOf(hand), lastPage.page);
    return lastPage.page;
  };

  /** Forgets all but the latest full records and returns the rows that have to go. */
  const trim = (): readonly string[] => {
    const dropped = [...full].slice(0, Math.max(0, full.size - FULL_HANDS));
    for (const [name] of dropped) full.delete(name);
    return dropped.map(([, row]) => row);
  };

  /** Adds what is not on the disk yet to what was read from there. */
  const joined = (summary: HandSummary, row: string, stored: string | null): HandRecord | null => {
    const text = unsaved.reduce((before, change) => {
      if (change.table !== RECORDS) return before;
      if ('put' in change && change.put.id === row) return change.put.text;
      if ('edit' in change && change.edit === row) return change.apply(before) ?? before;
      return before;
    }, stored);
    const record = decodeRecord(parseJson(text));
    return record && { summary, ...record };
  };

  const isOnDisk = (row: string): boolean => !unsaved.some((change) => change.table === RECORDS && 'put' in change && change.put.id === row);

  const rowOf = (hand: HandSummary | undefined): string | undefined => hand && full.get(nameOf(hand));

  /** The full hand, or null when only its summary is left. */
  const read = async (hand: HandSummary | undefined): Promise<HandRecord | null> => {
    const row = rowOf(hand);
    if (!hand || row === undefined) return null;
    const stored = isOnDisk(row) ? await db.get(RECORDS, row).catch(() => null) : null;
    // In the meantime its review may have come, or it may have been deleted.
    const now = hands.get()!.find((other) => isSame(other, hand));
    return now && rowOf(now) === row ? joined(now, row, stored) : null;
  };

  /** A table that came back older than its last hand plays that one to its end again. It is still one hand, so the version from before goes. */
  const forgetIfRepeated = async (before: HandSummary, again: HandRecord): Promise<void> => {
    const known = await read(before);
    if (!known || JSON.stringify(known.script.config) !== JSON.stringify(again.script.config)) return;
    const [page, row] = [pageOf(before), rowOf(before)];
    if (page === undefined || row === undefined) return;
    hands.set(hands.get()!.filter((other) => !isSame(other, before)));
    full.delete(nameOf(before));
    await change({ table: PAGES, edit: pageId(page), apply: dropSummary(before) }, { table: RECORDS, remove: row });
  };

  return {
    /** The list as far as it is known: null until it is loaded, which the first subscriber starts. */
    get: hands.get,
    subscribe(listener: () => void): () => void {
      void inTurn(() => {});
      return hands.subscribe(listener);
    },

    /** All summaries, practice included, oldest first. */
    summaries: (): Promise<readonly HandSummary[]> => inTurn(() => hands.get()!),

    listHands: (query?: HandQuery): Promise<readonly HandSummary[]> => inTurn(() => selectHands(hands.get()!, query)),

    /**
     * Never fails: a hand that cannot be stored stays in memory, `persistence()` turns to 'session',
     * and it is tried again every minute. Resolves after the first try. The hand is in the list before that.
     *
     * With an id that another hand has, both are kept: the new one is found under it, and the one before gets another.
     */
    saveHand: (record: HandRecord): Promise<void> =>
      inTurn(async () => {
        const { summary } = record;
        const row = encodeRecord(record);
        const page = (full.has(row.id) ? pageOf(summary) : undefined) ?? nextPage(summary);
        const rival = find(summary.id);
        full.set(row.id, row.id);
        insert(summary, rival);
        await change(
          { table: PAGES, edit: pageId(page), apply: putSummary(summary) },
          { table: RECORDS, put: row },
          ...trim().map((old) => ({ table: RECORDS, remove: old })),
        );
        if (rival && !isSame(rival, summary)) await forgetIfRepeated(rival, record);
      }),

    /** For the hand with this id that ended at the time in `summary`. Does nothing when it was deleted in the meantime. */
    updateReview: (id: string, review: HandReview, summary: HandSummary): Promise<void> =>
      inTurn(() => {
        const list = hands.get()!;
        const at = list.findIndex((hand) => isSame(hand, { ...summary, id }));
        const page = at < 0 ? undefined : pageOf(list[at]);
        if (page === undefined) return;
        const reviewed = { ...summary, id: list[at].id };
        hands.set(list.with(at, reviewed));
        return change(
          { table: PAGES, edit: pageId(page), apply: putSummary(reviewed) },
          { table: RECORDS, edit: rowOf(reviewed) ?? nameOf(reviewed), apply: putReview(review) },
        );
      }),

    /** Null when the hand is unknown or only its summary is left. */
    getHand: (id: string): Promise<HandRecord | null> => inTurn(() => read(find(id))),

    /** True when `getHand` can still open the hand. */
    hasRecord: (id: string): boolean => rowOf(find(id)) !== undefined,

    /** Rejects when the browser could not delete them. */
    deleteAll: (): Promise<void> => replace([], []),

    /** Everything there is, for backups, hands from other tabs included. Rejects when it cannot be read. */
    dump: (): Promise<{ readonly summaries: readonly HandSummary[]; readonly records: readonly HandRecord[] }> =>
      inTurn(() =>
        onDisk(async () => {
          await load();
          const stored = new Map((await db.all(RECORDS)).map(({ id, text }) => [id, text]));
          const list = hands.get()!;
          const records = list.flatMap((summary) => {
            const row = rowOf(summary);
            const record = row === undefined ? null : joined(summary, row, stored.get(row) ?? null);
            return record ? [record] : [];
          });
          return { summaries: list, records };
        }),
      ),

    /** Replaces everything, for backups. Rejects, and changes nothing, when it does not fit. */
    restore: (summaries: readonly HandSummary[], records: readonly HandRecord[]): Promise<void> => {
      const list = [...new Map(summaries.map((hand) => [nameOf(hand), hand])).values()].sort(byTime);
      const filled = Array.from({ length: Math.ceil(list.length / PAGE_SIZE) }, (_, page) => ({
        page,
        hands: list.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
      }));
      const latest = [...records].sort((a, b) => byTime(a.summary, b.summary)).slice(-FULL_HANDS);
      return replace(filled, latest);
    },
  };
}

export type HandHistory = ReturnType<typeof createHistory>;

/** In components: `useStore(handHistory)` gives all summaries, oldest first, or null while they are loading. */
export const handHistory: HandHistory = createHistory(openDatabase({ name: 'poker-trainer', version: 1, tables: [PAGES, RECORDS] }));

export const { saveHand, updateReview, getHand, listHands, summaries, hasRecord, deleteAll, subscribe } = handHistory;
