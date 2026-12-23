// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FakeIndexedDb, FakeStorage, sampleSummary } from '@/store/testing';

vi.mock('@/game/app', () => ({ session: { leave: () => {} }, brain: { importMemory: () => Promise.resolve() } }));
const files = vi.hoisted(() => ({ restore: vi.fn(), startOver: vi.fn(), copyText: vi.fn(), copiedText: vi.fn() }));
vi.mock('./backup', async (original) => ({ ...(await original<typeof import('./backup')>()), ...files }));

let root: Root;
let storage: FakeStorage;
const onRestored = vi.fn();
const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 30)));

async function visit({ blocked = false } = {}) {
  storage = new FakeStorage();
  storage.blocked = blocked;
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('indexedDB', new FakeIndexedDb().factory);
  vi.resetModules();
  const { DataSettings } = await import('./DataSettings');
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.body.firstElementChild as HTMLElement);
  await act(async () => root.render(<DataSettings onRestored={onRestored} />));
  await settled();
}

const text = () => document.body.textContent ?? '';
const button = (name: string) => [...document.querySelectorAll('button')].find((el) => el.textContent?.trim().startsWith(name));
/** Making a backup takes a moment, and longer on a busy machine. */
const appears = (name: string) =>
  vi.waitFor(async () => {
    await settled();
    const found = button(name);
    if (!found) throw new Error(`No button ${name}`);
    return found;
  });
const press = async (name: string) => {
  const found = await appears(name);
  found.focus();
  act(() => found.click());
  await settled();
};
/** The time it takes to read a question. Only the clock moves, nothing has to wait. */
const readIt = () => vi.advanceTimersByTime(600);
const DATA = {
  app: 'poker-trainer',
  version: 1,
  savedAt: '2026-03-09T12:00:00Z',
  hands: [1, 2, 3].map((n) => sampleSummary(n)),
  records: [],
  bankroll: { balance: 1_234_500, reloads: 0, reloaded: 0, moving: 0, stake: 0, table: null },
};
const BACKUP = JSON.stringify(DATA);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance'] });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.animate = () => ({}) as Animation;
  onRestored.mockReset();
  files.restore.mockReset().mockResolvedValue(undefined);
  files.startOver.mockReset().mockResolvedValue(undefined);
  files.copyText.mockReset().mockResolvedValue(true);
  files.copiedText.mockReset().mockResolvedValue(null);
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('warns only where nothing is stored', async () => {
  await visit();
  expect(text()).not.toContain('Not kept');
  await visit({ blocked: true });
  expect(text()).toContain('Not kept after you close this page');
});

it('explains the way to the Home Screen on an iPhone, as long as the app is not there', async () => {
  const row = () => button('Add to your Home Screen');
  await visit();
  expect(row()).toBeUndefined();
  const phone = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)');
  await visit();
  await press('Add to your Home Screen');
  expect(text()).toContain('open the Share menu');
  expect(text()).not.toContain('make a backup here first'); // there is nothing to take along yet
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
  await visit();
  expect(row()).toBeUndefined();
  phone.mockRestore();
});

it('opens one row at a time', async () => {
  await visit();
  await press('Back up');
  await appears('Copy');
  await press('Start over');
  expect(button('Copy')).toBeUndefined();
  expect(button('Delete all')).toBeDefined();
  await press('Start over');
  expect(button('Delete all')).toBeUndefined();
});

it('deletes nothing before the second step, and gives the focus back when the player thinks again', async () => {
  await visit();
  await press('Start over');
  expect(files.startOver).not.toHaveBeenCalled();
  await press('Keep');
  expect(files.startOver).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(button('Start over'));
  await press('Start over');
  await press('Delete all'); // it slid under the finger of a double tap
  expect(files.startOver).not.toHaveBeenCalled();
  readIt();
  await press('Delete all');
  expect(files.startOver).toHaveBeenCalledTimes(1);
});

it('shows what is in a backup before it replaces anything', async () => {
  await visit();
  await press('Restore a backup');
  files.copiedText.mockResolvedValueOnce('something else');
  await press('Paste');
  expect(document.querySelector('[role="alert"]')?.textContent).toContain('not a complete backup');
  files.copiedText.mockResolvedValueOnce(BACKUP);
  await press('Paste');
  const cells = [...document.querySelectorAll('tbody tr')].map((row) => [...row.children].map((cell) => cell.textContent));
  expect(cells).toEqual([
    ['From', 'Today', '9 Mar 2026'],
    ['Hands', '0', '3'],
    ['Bankroll', '$10,000', '$12,345'],
  ]);
  expect(text()).not.toContain('left out');
  await press('Replace'); // it slid under the finger of a double tap
  expect(files.restore).not.toHaveBeenCalled();
  readIt();
  await press('Replace');
  expect(files.restore).toHaveBeenCalledWith(BACKUP);
  expect(onRestored).toHaveBeenCalledTimes(1);
});

it('says before it replaces anything that some hands are damaged', async () => {
  await visit();
  await press('Restore a backup');
  files.copiedText.mockResolvedValueOnce(JSON.stringify({ ...DATA, hands: [...DATA.hands, 'damaged'] }));
  await press('Paste');
  expect(text()).toContain('1 hand in it cannot be read and will be left out.');
});

it('keeps the player informed when restoring fails, and can try again', async () => {
  await visit();
  await press('Restore a backup');
  files.copiedText.mockResolvedValueOnce(BACKUP);
  await press('Paste');
  files.restore.mockRejectedValueOnce(Object.assign(new Error('There is no room for this backup.'), { name: 'BackupError' }));
  readIt();
  await press('Replace');
  expect(document.querySelector('[role="alert"]')?.textContent).toBe('There is no room for this backup.');
  expect(onRestored).not.toHaveBeenCalled();
  await press('Replace');
  expect(onRestored).toHaveBeenCalledTimes(1);
});

it('takes a pasted text without the clipboard, and says how when it may not read it', async () => {
  await visit();
  await press('Restore a backup');
  await press('Paste');
  expect(document.querySelector('[role="alert"]')?.textContent).toContain('Paste it into the field yourself');
  const field = document.querySelector('textarea') as HTMLTextAreaElement;
  expect(document.activeElement).toBe(field);
  const paste = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), { clipboardData: { getData: () => BACKUP } });
  act(() => void field.dispatchEvent(paste));
  expect(paste.defaultPrevented).toBe(true);
  expect(text()).toContain('$12,345');
});

it('shows the text itself when it cannot be copied', async () => {
  await visit();
  await press('Back up');
  await press('Copy');
  expect(button('Copied')).toBeDefined();
  files.copyText.mockResolvedValueOnce(false);
  await press('Copied');
  const field = document.querySelector('textarea') as HTMLTextAreaElement;
  expect(JSON.parse(field.value)).toMatchObject({ app: 'poker-trainer' });
  expect(document.activeElement).toBe(field);
});
