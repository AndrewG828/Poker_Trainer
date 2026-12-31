// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buyIn } from '@/store/bankroll';
import { saveSession } from '@/store/session';
import { createTextArea } from '@/store/storage';
import { sampleSession } from '@/store/testing';
import { createWallet, NEW_WALLET } from '@/store/wallet';
import { followOtherTabs } from './followOtherTabs';

const toast = vi.hoisted(() => vi.fn<(text: string) => void>());
vi.mock('@/ui/kit', async () => ({ ...(await import('@/ui/kit/router')), toast }));

const reload = vi.fn();
let stop: () => void;
let startedAt = 0;

/** What another tab does with the money, and the news of it. */
function elsewhere(act: (wallet: ReturnType<typeof createWallet>) => void) {
  const wallet = createWallet(createTextArea(() => localStorage));
  wallet.load();
  act(wallet);
  window.dispatchEvent(new StorageEvent('storage', { key: null }));
}

const look = (state: DocumentVisibilityState) => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
};

const told = () => toast.mock.calls.map(([text]) => text);

function open() {
  const table = sampleSession({ startedAt: ++startedAt });
  buyIn(table.stacks[0]);
  saveSession(table);
}

beforeEach(() => {
  open();
  location.hash = '#table';
  stop = followOtherTabs(reload);
});

afterEach(() => {
  stop();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it('leaves the table that was closed in another tab, and says so once', () => {
  elsewhere((wallet) => wallet.close());
  expect(location.hash).toBe('#play');
  expect(told()).toEqual([expect.stringContaining('this table is closed')]);
  expect(reload).not.toHaveBeenCalled();
});

it('stays on every other page, and does not speak of the table that is open there', () => {
  for (const page of ['#ranges', '#friends/KXY42']) {
    toast.mockClear();
    open();
    location.hash = page;
    elsewhere((wallet) => wallet.close());
    expect(location.hash).toBe(page);
    expect(told()).toEqual([expect.stringContaining('Your table for one was closed')]);
  }
});

it('waits with the message until somebody looks', () => {
  look('hidden');
  elsewhere((wallet) => wallet.close());
  expect(location.hash).toBe('#play');
  expect(toast).not.toHaveBeenCalled();
  look('visible');
  look('visible');
  expect(toast).toHaveBeenCalledOnce();
});

it('starts afresh when everything was replaced by a backup', () => {
  elsewhere((wallet) => wallet.restore(NEW_WALLET, []));
  expect(reload).toHaveBeenCalledOnce();
  expect(toast).not.toHaveBeenCalled();
});

it('says nothing about a hand that was only played on', () => {
  elsewhere((wallet) => wallet.save(sampleSession({ startedAt })));
  expect(location.hash).toBe('#table');
  expect(toast).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
});
