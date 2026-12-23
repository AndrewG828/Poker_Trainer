import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeStorage, sampleScript, sampleSession } from './testing';
import type { SavedSession } from './types';

/** The app's own modules, freshly loaded: what a visit, or a reload after a crash, starts with. */
async function visit() {
  vi.resetModules();
  const [bank, table] = await Promise.all([import('./bankroll'), import('./session')]);
  return { ...bank, ...table };
}

const STACKS = [100_000, 100_000, 100_000];
const table = sampleSession({ stacks: STACKS });
const after = (session: SavedSession, chips: number): SavedSession => ({ ...session, stacks: [chips, 90_000, 90_000], hands: session.hands + 1 });

describe('bankroll and saved table', () => {
  let storage: FakeStorage;
  beforeEach(() => {
    storage = new FakeStorage();
    vi.stubGlobal('localStorage', storage);
  });

  it('starts with $10,000', async () => {
    const app = await visit();
    expect(app.bankroll.get()).toEqual({ balance: 1_000_000, reloads: 0, reloaded: 0 });
    expect(app.totalWorth.get()).toBe(1_000_000);
    expect(app.savedSession.get()).toBeNull();
    expect(app.worthSeries.get()).toHaveLength(1);
    expect(app.todayChange(app.worthSeries.get())).toBe(0);
  });

  it('takes a table through a crash in the middle of a hand', async () => {
    const first = await visit();
    const changes = vi.fn();
    first.totalWorth.subscribe(changes);
    expect(first.buyIn(100_000)).toBe(true);
    const inHand = { ...table, script: sampleScript('h', STACKS) };
    first.saveSession(table);
    first.saveSession(inHand);
    expect(first.bankroll.get().balance).toBe(900_000);
    expect(first.totalWorth.get()).toBe(1_000_000);
    // Moving money to the table is not a change of what the player owns.
    expect(changes).not.toHaveBeenCalled();

    const second = await visit();
    expect(second.savedSession.get()).toEqual(inHand);
    expect(second.loadSession()).toEqual(inHand);
    expect(second.bankroll.get().balance).toBe(900_000);
    expect(second.totalWorth.get()).toBe(1_000_000);

    second.saveSession(after(table, 120_000));
    expect(second.totalWorth.get()).toBe(1_020_000);
    expect(second.todayChange(second.worthSeries.get())).toBe(20_000);
    expect(second.cashOut(120_000)).toBe(true);
    second.clearSession();
    expect(second.bankroll.get().balance).toBe(1_020_000);

    const third = await visit();
    expect(third.savedSession.get()).toBeNull();
    expect(third.bankroll.get()).toEqual({ balance: 1_020_000, reloads: 0, reloaded: 0 });
    expect(third.worthSeries.get().map((point) => point.worth)).toEqual([1_000_000, 1_020_000]);
  });

  it('refuses what cannot be paid', async () => {
    const app = await visit();
    expect(app.buyIn(1_000_001)).toBe(false);
    expect(app.cashOut(5)).toBe(false);
    expect(app.bankroll.get().balance).toBe(1_000_000);
    expect(() => app.buyIn(-5)).toThrow(RangeError);
    expect(() => app.buyIn(0.5)).toThrow(RangeError);
  });

  it('tops up for free, but only a player who is nearly broke, and keeps it out of the graph', async () => {
    const app = await visit();
    expect(app.canReload()).toBe(false);
    expect(app.reload()).toBe(false);
    app.buyIn(1_000_000);
    app.saveSession({ ...table, stacks: [1_000_000, 100_000, 100_000] });
    expect(app.canReload()).toBe(false);
    app.saveSession(after(table, 200_000));
    expect(app.canReload()).toBe(true);
    expect(app.reload()).toBe(true);
    expect(app.bankroll.get()).toEqual({ balance: 800_000, reloads: 1, reloaded: 800_000 });
    expect(app.totalWorth.get()).toBe(app.START);
    expect(app.canReload()).toBe(false);
    expect(app.worthSeries.get().map((point) => point.worth)).toEqual([1_000_000, 200_000]);
    expect((await visit()).bankroll.get().reloaded).toBe(800_000);
  });

  it('gives the chips back when a saved table cannot be continued', async () => {
    const app = await visit();
    app.buyIn(100_000);
    app.saveSession({ ...table, script: sampleScript('h', STACKS) });
    const stored = JSON.parse(storage.items.get('poker-trainer.wallet')!);
    stored.data.table.script.actions.push({ kind: 'raise', to: 3 });
    storage.items.set('poker-trainer.wallet', JSON.stringify(stored));
    const next = await visit();
    expect(next.loadSession()).toBeNull();
    expect(next.bankroll.get().balance).toBe(1_000_000);
  });

  it('works for one visit when storage is blocked, and says so', async () => {
    storage.blocked = true;
    const app = await visit();
    const { persistence } = await import('./storage');
    app.buyIn(100_000);
    app.saveSession(table);
    expect(app.loadSession()).toEqual(table);
    expect(app.bankroll.get().balance).toBe(900_000);
    expect(persistence()).toBe('session');
    expect((await visit()).bankroll.get().balance).toBe(1_000_000);
  });
});
