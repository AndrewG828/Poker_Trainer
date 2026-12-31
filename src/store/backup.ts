/** Everything the app remembers as one piece of text: to keep it safe, or to move it to another phone. */
import type { HandSummary } from '@/coach/types';
import type { Cents } from '@/poker/types';
import { wallet } from './bankroll';
import { decodeRecord, handHistory } from './history';
import { clearMemory, loadMemory, saveMemory } from './memory';
import { sanitizeSettings, settings } from './settings';
import { KEYS, localText, persistence, type Key } from './storage';
import type { HandRecord } from './types';
import { isInteger, isRecord, isText, readSummary } from './validate';
import { decodeWallet, encodeMoney, NEW_WALLET, worth } from './wallet';
import { decodePoints, encodePoints } from './worth';

const APP = 'poker-trainer';
const VERSION = 1;

/** Its message is written for the player. */
export class BackupError extends Error {
  override readonly name = 'BackupError';
}

/* ---- the small values ---- */

type Fields = Readonly<Record<string, unknown>>;

interface Part {
  /** What of it goes into the file. */
  save(): Fields;
  /** Puts what the file says in place of what is here. Without anything it can use, it is the first day again. */
  restore(file: Fields): void;
}

const money: Part = {
  save: () => ({ bankroll: encodeMoney(wallet.state.get()), worth: encodePoints(wallet.points.get()) }),
  restore: (file) => wallet.restore(decodeWallet(file.bankroll) ?? NEW_WALLET, decodePoints(file.worth) ?? []),
};

const preferences: Part = {
  save: () => ({ settings: settings.get() }),
  restore: (file) => settings.set(sanitizeSettings(file.settings)),
};

const memory: Part = {
  save: () => ({ memory: loadMemory() }),
  restore: (file) => (isText(file.memory) ? saveMemory(file.memory) : clearMemory()),
};

/** For values that belong to a screen: they travel as they are stored, and only the screen looks inside. */
const asStored = (key: Key): Part => ({
  save: () => ({ [key]: parseJson(localText.read(key)) }),
  restore: (file) => localText.replace(key, isRecord(file[key]) ? JSON.stringify(file[key]) : null),
});

/** Who this device is at a table with friends. Another phone is somebody else there, so it stays behind. */
const identity: Part = { save: () => ({}), restore: () => {} };

/** One answer for every value the app stores. */
const PARTS: Readonly<Record<Key, Part>> = {
  wallet: money,
  worth: money,
  settings: preferences,
  memory,
  ranges: asStored('ranges'),
  lobby: asStored('lobby'),
  friends: identity,
};
const parts: ReadonlySet<Part> = new Set(Object.values(PARTS));

/* ---- the file ---- */

function parseJson(text: string | null): unknown {
  try {
    return JSON.parse(text ?? 'null');
  } catch {
    return null;
  }
}

/** Throws a `BackupError` when the hands cannot be read, rather than leaving them out. */
export async function exportAll(): Promise<string> {
  const { summaries, records } = await handHistory.dump().catch(() => {
    throw new BackupError('The stored hands could not be read, so no backup was made. Please try again in a moment.');
  });
  return JSON.stringify({
    app: APP,
    version: VERSION,
    savedAt: new Date().toISOString(),
    ...Object.assign({}, ...[...parts].map((part) => part.save())),
    hands: summaries,
    records: records.map(({ summary, ...record }) => ({ id: summary.id, ...record })),
  });
}

interface Backup {
  readonly file: Fields;
  readonly worth: Cents;
  /** Those that can be read, each of them once. */
  readonly hands: ReadonlyMap<unknown, HandSummary>;
  readonly skipped: number;
  readonly records: readonly unknown[];
}

function open(json: string): Backup {
  const file = parseJson(json);
  if (!isRecord(file) || file.app !== APP || !isInteger(file.version)) {
    throw new BackupError('This is not a complete backup from Poker Trainer. Copy all of it and try again.');
  }
  if (file.version > VERSION) {
    throw new BackupError('This backup comes from a newer version of Poker Trainer. Load the app again, then try once more.');
  }
  const bank = decodeWallet(file.bankroll);
  if (!bank || !Array.isArray(file.hands) || !Array.isArray(file.records)) {
    throw new BackupError('This backup is damaged and cannot be restored.');
  }
  const hands = new Map(file.hands.flatMap((entry) => readSummary(entry) ?? []).map((hand) => [hand.id, hand]));
  return { file, worth: worth(bank), hands, skipped: file.hands.length - hands.size, records: file.records };
}

export interface BackupInfo {
  /** When it was made, or null when it does not say. */
  readonly savedAt: number | null;
  readonly worth: Cents;
  readonly hands: number;
  /** Hands that are damaged, or in it twice. Restoring leaves them out. */
  readonly skipped: number;
}

/** What is in a backup, without changing anything. Throws a `BackupError` when it cannot be restored. */
export function inspectBackup(json: string): BackupInfo {
  const { file, worth, hands, skipped } = open(json);
  const savedAt = isText(file.savedAt) ? Date.parse(file.savedAt) : NaN;
  return { savedAt: Number.isNaN(savedAt) ? null : savedAt, worth, hands: hands.size, skipped };
}

const isFull = (error: unknown): boolean => error instanceof Error && error.name === 'QuotaExceededError';

/**
 * Replaces everything with the content of a backup, or throws a `BackupError` that
 * says what was changed: nothing, except when the money no longer fits after the
 * hands. Reload the page afterwards: the bots still remember what they knew before.
 */
export async function importAll(json: string): Promise<void> {
  const { file, hands, records } = open(json);
  const full = records.flatMap((entry): HandRecord[] => {
    const summary = isRecord(entry) && hands.get(entry.id);
    const record = summary && decodeRecord(entry);
    return record ? [{ summary, ...record }] : [];
  });

  try {
    // First, because it is by far the largest part.
    await handHistory.restore([...hands.values()], full);
  } catch (error) {
    throw new BackupError(
      isFull(error)
        ? 'The hands do not fit into the storage of this browser. Nothing was changed.'
        : 'This browser could not store the hands. Nothing was changed. Please try again.',
    );
  }
  const before = persistence();
  for (const part of parts) part.restore(file);
  if (before === 'durable' && persistence() === 'session') {
    throw new BackupError('The hands were restored, but the money and the settings do not fit into the storage of this browser.');
  }
}

/** Back to the first day: nothing the app has ever stored is left. Reload the page afterwards. */
export async function resetAll(): Promise<void> {
  try {
    await handHistory.deleteAll();
  } catch {
    throw new BackupError('This browser could not delete the hands. Nothing was changed. Please try again.');
  }
  for (const key of KEYS) localText.remove(key);
  for (const part of parts) part.restore({});
}
