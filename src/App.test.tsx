// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Friends, FriendsState } from '@/online/friends';
import { createStore } from '@/store/createStore';
import { saveSession } from '@/store/session';
import { createTextArea } from '@/store/storage';
import { sampleSession } from '@/store/testing';
import { createWallet } from '@/store/wallet';
import { navigate, Screen } from '@/ui/kit';
import { follow, friendsTable } from '@/ui/friends/table';
import { App } from './App';

// The shell is tested without the real screens, and without the engine.
const { page, table, loadEngine, keepOffline, catchUp } = vi.hoisted(() => ({
  page: (title: string, link?: string) => ({ default: () => <Screen title={title}>{link && <a href={link}>{link}</a>}</Screen> }),
  table: { broken: false },
  loadEngine: vi.fn(),
  keepOffline: vi.fn(),
  catchUp: vi.fn(),
}));
vi.mock('@/ui/lobby/start', () => ({ loadEngine }));
vi.mock('./offline/keep', () => ({ keepOffline }));
vi.mock('@/ui/hands/catchUp', () => ({ catchUp }));
vi.mock('@/ui/lobby/LobbyScreen', () => page('Play'));
vi.mock('@/ui/table/TableScreen', () => ({
  default: () => {
    if (table.broken) throw new Error('This table cannot be read');
    return <Screen title="Table">{null}</Screen>;
  },
}));
vi.mock('@/ui/friends/FriendsScreen', () => page('Friends'));
vi.mock('@/ui/hands/HandsScreen', () => page('Hands', '#hands/7'));
vi.mock('@/ui/hands/HandScreen', () => page('Hand', '#hands'));
vi.mock('@/ui/ranges/RangesScreen', () => page('Ranges'));
vi.mock('@/ui/progress/ProgressScreen', () => page('Progress'));
vi.mock('@/ui/settings/SettingsSheet', () => ({ default: () => null }));

let root: Root;
/** The media queries that are true. */
const media = new Set<string>();
const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 30)));

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: media.has(query), addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.animate = () => ({}) as Animation;
  document.body.innerHTML = '<div id="root"></div>';
  location.hash = '#hands';
  root = createRoot(document.body.firstElementChild as HTMLElement);
  act(() => root.render(<App />));
  await settled();
});

afterEach(() => {
  act(() => root.unmount());
  media.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const title = () => document.querySelector('h1')?.textContent;
const scroller = () => document.querySelector('[data-scroller]');

it('gives the focus to the screen, so that keys scroll it', () => {
  expect(title()).toBe('Hands');
  expect(document.activeElement).toBe(scroller());
});

it('gives the focus to the next screen when the link that had it is gone', async () => {
  document.querySelector<HTMLElement>('main a')?.focus();
  act(() => navigate({ screen: 'hands', id: '7' }));
  await settled();
  expect(title()).toBe('Hand');
  expect(document.activeElement).toBe(scroller());
});

it('leaves the focus on the tab that was pressed', async () => {
  const tab = document.querySelector<HTMLElement>('.k-tab[href="#ranges"]');
  tab?.focus();
  act(() => navigate('ranges'));
  await settled();
  expect(title()).toBe('Ranges');
  expect(document.activeElement).toBe(tab);
});

it('names the page after the screen', async () => {
  expect(document.title).toBe('Hands – Poker Trainer');
  act(() => navigate('play'));
  await settled();
  expect(document.title).toBe('Poker Trainer');
});

it('leaves a single hand the whole screen of a phone', async () => {
  const tabs = document.querySelector<HTMLElement>('.k-tabbar');
  const isAway = () => ['data-hidden', 'inert'].map((name) => tabs?.hasAttribute(name));
  expect(isAway()).toEqual([false, false]);
  act(() => navigate({ screen: 'hands', id: '7' }));
  expect(isAway()).toEqual([false, false]);
  act(() => navigate('hands'));

  media.add('(max-width: 759px), (max-height: 500px)');
  act(() => navigate({ screen: 'hands', id: '7' }));
  await settled();
  expect(isAway()).toEqual([true, true]);
  act(() => navigate('hands'));
  await settled();
  expect(isAway()).toEqual([false, false]);
});

it('goes home from a table that was closed in another tab, and says why', async () => {
  saveSession(sampleSession({ startedAt: 1 }));
  act(() => navigate('table'));
  await settled();
  expect(title()).toBe('Table');

  const otherTab = createWallet(createTextArea(() => localStorage));
  otherTab.load();
  otherTab.close();
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key: null })));
  await settled();
  expect(title()).toBe('Play');
  expect(document.querySelector('.k-toast')?.textContent).toContain('this table is closed');
});

describe('a table with friends', () => {
  const tabs = () => document.querySelector('.k-tabbar');
  const tell = (now: Partial<FriendsState>) => act(() => friends.set({ ...friends.get(), ...now }));
  const friends = createStore<FriendsState>({ canConnect: true, stage: 'none', code: null, isHost: false, invitation: null, trouble: null, session: null, left: null, parted: null });
  beforeEach(() => follow(friends as unknown as Friends));
  afterEach(() => tell({ stage: 'none', trouble: null, left: null }));

  it('has the whole screen once it is open, and the tabs again when the player looks at something else', async () => {
    act(() => navigate('friends'));
    await settled();
    expect(title()).toBe('Friends');
    expect(document.title).toBe('Friends – Poker Trainer');
    expect(tabs()?.hasAttribute('data-hidden')).toBe(false);
    tell({ stage: 'open', code: 'KXY42' });
    await settled();
    expect(tabs()?.hasAttribute('data-hidden')).toBe(true);
    act(() => navigate('hands'));
    await settled();
    expect(tabs()?.hasAttribute('data-hidden')).toBe(false);
    expect(friendsTable.get().stage).toBe('open');
  });

  it('stays the same screen when the address gets its code', async () => {
    act(() => navigate('friends'));
    await settled();
    const before = scroller();
    act(() => navigate({ screen: 'friends', id: 'KXY42' }, { replace: true }));
    await settled();
    expect(scroller()).toBe(before);
  });

  it('says on another screen that it is over', async () => {
    tell({ stage: 'open', code: 'KXY42' });
    tell({ stage: 'none', trouble: 'closed' });
    await settled();
    expect(document.querySelector('.k-toast')?.textContent).toContain('The table is closed');
  });
});

describe('a screen that cannot open without a connection', () => {
  const ways = () => [...document.querySelectorAll('main button, main a')].map((el) => el.textContent?.trim());
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {}); // React reports what the guard catches
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    table.broken = true;
  });
  afterEach(() => {
    table.broken = false;
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  it('does not offer to load the app again, because then all of it would be gone', async () => {
    act(() => navigate('table'));
    await settled();
    expect(title()).toBe('You are offline');
    expect(ways()).toEqual(['Back to Play']);
  });

  it('offers it where the browser has given out its own copy of the app', async () => {
    Object.defineProperty(navigator, 'serviceWorker', { value: { controller: {} }, configurable: true });
    act(() => navigate('table'));
    await settled();
    expect(title()).toBe('Something broke');
    expect(ways()).toEqual(['Load again', 'Back to Play']);
  });
});

it('asks the browser to keep the finished app, but not before the first hand can be played', async () => {
  act(() => root.unmount());
  vi.stubEnv('PROD', true);
  vi.useFakeTimers();
  let arrive = () => {};
  loadEngine.mockReturnValue(new Promise<void>((resolve) => (arrive = resolve)));
  root = createRoot(document.body.firstElementChild as HTMLElement);
  act(() => root.render(<App />));
  await act(() => vi.advanceTimersByTimeAsync(5000));
  vi.useRealTimers();
  await vi.waitFor(() => expect(loadEngine).toHaveBeenCalledTimes(1));
  expect(catchUp).toHaveBeenCalledTimes(1);
  expect(keepOffline).not.toHaveBeenCalled();
  arrive();
  await vi.waitFor(() => expect(keepOffline).toHaveBeenCalledTimes(1));
});

it('leads home from a table that cannot open, and only from there', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  table.broken = true;
  act(() => navigate('table'));
  await settled();
  const wayHome = () => document.querySelector<HTMLAnchorElement>('main a[href="#play"]');
  expect(document.querySelector('main')?.textContent).toContain('This screen could not open');
  expect(wayHome()?.textContent).toContain('Back to Play');

  act(() => navigate('play'));
  await settled();
  expect(title()).toBe('Play');
  expect(wayHome()).toBeNull();

  table.broken = false;
  act(() => navigate('table'));
  await settled();
  expect(title()).toBe('Table');
});
