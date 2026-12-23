// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeIndexedDb, FakeStorage, sampleRecord, sampleSession } from '@/store/testing';

const game = vi.hoisted(() => ({ leave: vi.fn(), importMemory: vi.fn() }));
vi.mock('@/game/app', () => ({ session: { leave: game.leave }, brain: { importMemory: game.importMemory } }));

let storage: FakeStorage;

/** A device nobody has played on yet. */
function newDevice({ blocked = false } = {}) {
  storage = new FakeStorage();
  storage.blocked = blocked;
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('indexedDB', new FakeIndexedDb().factory);
}

/** Opens the page. */
async function visit() {
  vi.resetModules();
  const [backup, bank, table, history, memory, lobby] = await Promise.all([
    import('./backup'),
    import('@/store/bankroll'),
    import('@/store/session'),
    import('@/store/history'),
    import('@/store/memory'),
    import('@/ui/lobby/setup'),
  ]);
  return { ...backup, ...bank, ...table, ...history, ...memory, ...lobby };
}

/** What a player would copy who has played two hands and lost $600 of $1,000 at a table that is still open. */
async function backupOfAPlayer(): Promise<string> {
  newDevice();
  const app = await visit();
  app.buyIn(100_000);
  app.saveSession(sampleSession());
  app.saveSession(sampleSession({ stacks: [40_000, 130_000, 130_000], hands: 2 }));
  app.saveMemory('{"hero":[1,2,3]}');
  await app.saveHand(sampleRecord(1));
  await app.saveHand(sampleRecord(2));
  return (await import('@/store/backup')).exportAll();
}

beforeEach(() => {
  game.leave.mockReset();
  game.importMemory.mockReset().mockResolvedValue(undefined);
  location.hash = '#progress';
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('restore', () => {
  it('replaces everything, and then starts the page afresh', async () => {
    const text = await backupOfAPlayer();
    newDevice();
    const reload = vi.fn();
    const app = await visit();
    await app.restore(text, reload);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(location.hash).toBe('#play');
    const later = await visit();
    expect(later.totalWorth.get()).toBe(940_000);
    expect(await later.summaries()).toHaveLength(2);
    expect(later.loadMemory()).toBe('{"hero":[1,2,3]}');
  });

  it('goes on without a fresh start where nothing is stored, because that would lose it again', async () => {
    const text = await backupOfAPlayer();
    newDevice({ blocked: true });
    const reload = vi.fn();
    const app = await visit();
    await app.restore(text, reload);
    expect(reload).not.toHaveBeenCalled();
    expect(game.leave).toHaveBeenCalledTimes(1);
    expect(game.importMemory).toHaveBeenCalledWith('{"hero":[1,2,3]}');
    expect(app.totalWorth.get()).toBe(940_000);
    expect(location.hash).toBe('#play');
  });

  it('changes nothing when the backup is damaged', async () => {
    newDevice();
    const reload = vi.fn();
    const app = await visit();
    await expect(app.restore('{"app":"poker-trainer"', reload)).rejects.toThrow();
    expect(reload).not.toHaveBeenCalled();
    expect(location.hash).toBe('#progress');
  });
});

it('starts over as if nobody had ever been here', async () => {
  await backupOfAPlayer();
  const app = await visit();
  app.lastSetup.write(app.FIRST_TABLE);
  const reload = vi.fn();
  await app.startOver(reload);
  expect(reload).toHaveBeenCalledTimes(1);
  const later = await visit();
  expect(later.totalWorth.get()).toBe(later.START);
  expect(later.lastSetup.read()).toBeNull();
  expect(later.loadMemory()).toBeNull();
  expect(await later.summaries()).toEqual([]);
});

describe('copyText', () => {
  const near = () => document.body.appendChild(document.createElement('div'));
  const clipboard = (writeText: () => Promise<void>) => vi.stubGlobal('navigator', { clipboard: { writeText } });

  it('uses the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    clipboard(writeText);
    expect(await (await visit()).copyText('backup', near())).toBe(true);
    expect(writeText).toHaveBeenCalledWith('backup');
  });

  it('selects the text and copies it the old way when the clipboard is refused', async () => {
    clipboard(() => Promise.reject(new DOMException('no', 'NotAllowedError')));
    let selected = '';
    document.execCommand = () => {
      const area = document.activeElement as HTMLTextAreaElement;
      selected = area.value.slice(area.selectionStart, area.selectionEnd);
      return true;
    };
    const button = document.body.appendChild(document.createElement('button'));
    button.focus();
    expect(await (await visit()).copyText('backup', near())).toBe(true);
    expect(selected).toBe('backup');
    expect(document.querySelector('textarea')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('admits it when neither works', async () => {
    vi.stubGlobal('navigator', {});
    document.execCommand = () => {
      throw new Error('no such command');
    };
    expect(await (await visit()).copyText('backup', near())).toBe(false);
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('does not even ask in a frame that may not', async () => {
    const writeText = vi.fn();
    clipboard(writeText);
    Object.assign(document, { featurePolicy: { allowsFeature: () => false } });
    document.execCommand = () => true;
    const { copyText, copiedText } = await visit();
    expect(await copyText('backup', near())).toBe(true);
    expect(await copiedText()).toBeNull();
    expect(writeText).not.toHaveBeenCalled();
    Object.assign(document, { featurePolicy: undefined });
  });
});

describe('the file', () => {
  it('is named after the day of the player', async () => {
    const { fileName } = await visit();
    expect(fileName(new Date(2026, 2, 9, 0, 5))).toBe('poker-trainer-2026-03-09.json');
    expect(fileName(new Date(2026, 10, 30, 23, 55))).toBe('poker-trainer-2026-11-30.json');
  });

  it('has a size people can read', async () => {
    const { sizeOf } = await visit();
    expect([1, 1400, 340_000, 1_240_000].map((length) => sizeOf('x'.repeat(length)))).toEqual(['1 KB', '1 KB', '340 KB', '1.2 MB']);
  });
});
