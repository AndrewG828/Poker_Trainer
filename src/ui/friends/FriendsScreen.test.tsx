// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionState } from '@/game/types';
import { newBook } from '@/online/dealer';
import type { FriendsState } from '@/online/friends';
import { FIRST_SETUP, saveFriends } from '@/online/saved';
import { createStore } from '@/store/createStore';
import type { Store } from '@/store/createStore';
import { navigate } from '@/ui/kit';
import FriendsScreen from './FriendsScreen';
import { company, friend } from './testing';

const game = vi.hoisted(() => ({ store: null as unknown, look: vi.fn(), open: vi.fn(), join: vi.fn(), resume: vi.fn(), leave: vi.fn(), forgetTrouble: vi.fn(), deal: vi.fn(), remove: vi.fn() }));
vi.mock('@/game/app', async () => {
  const { createStore: create } = await import('@/store/createStore');
  const store = create({ stage: 'none' });
  game.store = store;
  return { friends: { ...game, ...store }, session: {}, brain: {} };
});
vi.mock('@/game/sound', () => ({ sound: { unlock: () => {}, play: () => {} } }));
vi.mock('@/ui/table/screen/OpenTable', () => ({ OpenTable: () => <p>The table</p> }));

const NONE: FriendsState = { canConnect: null, stage: 'none', code: null, isHost: false, invitation: null, trouble: null, session: null, left: null, parted: [] };
const friends = game.store as Store<FriendsState>;

let root: Root;
const text = () => document.querySelector('main, #root')?.textContent ?? '';
const labels = () => [...document.querySelectorAll('.fr button')].map((el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim());
const button = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim() === name)!;
const press = (name: string) => act(async () => button(name).click());
const field = (at = 0) => document.querySelectorAll<HTMLInputElement>('.fr-field input')[at];
const type = (input: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
const tell = (change: Partial<FriendsState>) => act(async () => friends.set({ ...friends.get(), ...change }));
const visit = async (hash: string) => {
  location.hash = hash;
  await act(async () => root.render(<FriendsScreen />));
};
/** The table is open, and this is what its session says. */
const seated = (changes: Partial<SessionState>, more: Partial<FriendsState> = {}): Partial<FriendsState> => {
  const session = createStore({ phase: 'closed', setup: { players: 4, bb: 200, depth: 100, opponents: 'gto', freshStacks: false }, company: company({ hasBegun: false }), ...changes } as SessionState);
  return { stage: 'open', code: 'KXY42', session: session as unknown as FriendsState['session'], ...more };
};

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.animate = () => ({}) as Animation;
  vi.clearAllMocks();
  localStorage.clear();
  friends.set(NONE);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.body.firstElementChild as HTMLElement);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

describe('the way to a table', () => {
  it('can be used before it is known whether devices can be connected', async () => {
    await visit('#friends');
    expect(game.look).toHaveBeenCalledTimes(1);
    await type(field(), '  Sam ');
    await press('Open the table');
    expect(game.open).toHaveBeenCalledWith('Sam', FIRST_SETUP);
  });

  it('asks for a name before anything else', async () => {
    await visit('#friends');
    await press('Open the table');
    expect(game.open).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field());
    expect(document.querySelector('.fr-field[data-missing]')).not.toBeNull();
  });

  it('has a key after the name that leads on, and opens no table by itself', async () => {
    const enter = () => act(async () => void field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })));
    await visit('#friends');
    await type(field(), 'Sam');
    field().focus();
    await enter();
    expect(document.activeElement).toBe(document.body);
    await act(async () => document.querySelectorAll<HTMLElement>('.fr-door > .k-seg [role="radio"]')[1].click());
    await enter();
    expect(document.activeElement).toBe(field(1));
    expect([game.open, game.join].some((way) => way.mock.calls.length > 0)).toBe(false);
  });

  it('takes a whole link in place of the code', async () => {
    await visit('#friends');
    await type(field(), 'Sam');
    await act(async () => document.querySelectorAll<HTMLElement>('.fr-door > .k-seg [role="radio"]')[1].click());
    expect(button('Join').disabled).toBe(true);
    await type(field(1), 'Play poker with me: http://10.0.0.2:4173/#friends/KXY42');
    expect(field(1).value).toBe('KXY42');
    await press('Join');
    expect(game.join).toHaveBeenCalledWith('Sam', 'KXY42');
  });

  it('asks somebody with a link for the name only, and keeps the code', async () => {
    await visit('#friends/kxy42');
    expect(document.querySelectorAll('.fr-field')).toHaveLength(1);
    expect(text()).toContain('KXY42');
    await press('Join the table');
    expect(game.join).not.toHaveBeenCalled();
    await type(field(), 'Sam');
    await press('Join the table');
    expect(game.join).toHaveBeenCalledWith('Sam', 'KXY42');
  });

  it('goes straight to the table when the name is known', async () => {
    saveFriends({ name: 'Sam' });
    await visit('#friends/KXY42');
    expect(game.join).toHaveBeenCalledWith('Sam', 'KXY42');
  });

  it('goes back to the own seat when the page is loaded again', async () => {
    saveFriends({ name: 'Sam' });
    friends.set({ ...NONE, left: 'KXY42' });
    await visit('#friends/KXY42');
    expect(game.resume).toHaveBeenCalledTimes(1);
    expect(game.join).not.toHaveBeenCalled();
  });

  it('gives up nothing without being asked when a link leads to another table', async () => {
    saveFriends({ name: 'Sam' });
    friends.set({ ...NONE, left: 'ABCDE' });
    await visit('#friends/KXY42');
    expect([game.resume, game.join].some((way) => way.mock.calls.length > 0)).toBe(false);
    await press('Leave it and join KXY42');
    expect(game.join).toHaveBeenCalledWith('Sam', 'KXY42');
  });

  it('offers the other table first to a guest, and tells the host what leaving means', async () => {
    const buttons = () => labels().filter((label) => /Go back to it|join/.test(label));
    saveFriends({ name: 'Sam', table: { code: 'ABCDE', host: 'ann', book: null, seenAt: Date.now() } });
    friends.set({ ...NONE, left: 'ABCDE' });
    await visit('#friends/KXY42');
    expect(buttons()).toEqual(['Leave it and join KXY42', 'Go back to it']);
    expect(text()).not.toContain('it ends for everybody');
    saveFriends({ table: { code: 'ABCDE', host: 'me', book: newBook(FIRST_SETUP, 0), seenAt: 0 } });
    await tell({ canConnect: true });
    expect(buttons()).toEqual(['Go back to it', 'Leave it and join KXY42']);
    expect(text()).toContain('it ends for everybody');
  });

  it('does not lead back by the address alone to a table the player has left', async () => {
    saveFriends({ name: 'Sam' });
    friends.set({ ...NONE, parted: [{ code: 'KXY42', isHost: false }] });
    await visit('#friends/KXY42');
    expect(game.join).not.toHaveBeenCalled();
    await press('Join the table');
    expect(game.join).toHaveBeenCalledWith('Sam', 'KXY42');
    friends.set({ ...NONE, parted: [{ code: 'KXY42', isHost: false }, { code: 'ABCDE', isHost: true }] });
    await act(async () => navigate({ screen: 'friends', id: 'ABCDE' }));
    expect(location.hash).toBe('#friends');
    expect(game.join).toHaveBeenCalledTimes(1);
  });

  it('keeps the seat in view without a network, and goes back to it as soon as there is one', async () => {
    saveFriends({ name: 'Sam' });
    friends.set({ ...NONE, left: 'KXY42', canConnect: false });
    await visit('#friends/KXY42');
    expect(text()).toContain('Your table KXY42');
    await act(async () => window.dispatchEvent(new Event('online')));
    expect(game.resume).toHaveBeenCalledTimes(1);
    await tell({ trouble: 'no-way' });
    await act(async () => window.dispatchEvent(new Event('online')));
    expect(game.resume).toHaveBeenCalledTimes(2);
  });

  it('cannot end a table that another tab has open', async () => {
    friends.set({ ...NONE, left: 'KXY42', trouble: 'in-use' });
    await visit('#friends');
    expect(text()).toContain('Open in another tab');
    expect(labels().filter((label) => /End it|Leave it/.test(label))).toEqual([]);
  });

  it('says what went wrong once, and not again on the next visit', async () => {
    await visit('#friends');
    await act(async () => root.render(null));
    expect(game.forgetTrouble).toHaveBeenCalledTimes(1);
  });

  it('offers no dead buttons where devices cannot be connected', async () => {
    await visit('#friends');
    await tell({ canConnect: false });
    expect(text()).toContain('npm start');
    expect(document.querySelector('.fr-field')).toBeNull();
    expect(labels()).toContain('Look again');
  });

  it('does not lead to a table again that is over', async () => {
    saveFriends({ name: 'Sam' });
    await visit('#friends/KXY42');
    await tell(seated({}));
    await tell({ ...NONE, trouble: 'closed' });
    expect(location.hash).toBe('#friends');
    expect(text()).toContain('The table is closed');
  });
});

describe('the table', () => {
  it('has its code in the address, but not when somebody has gone elsewhere', async () => {
    await visit('#friends');
    await tell(seated({}));
    expect(location.hash).toBe('#friends/KXY42');
    await act(async () => navigate('play'));
    expect(location.hash).toBe('#play');
  });

  it('is a room where all wait, until there are cards', async () => {
    await visit('#friends');
    await tell(seated({}));
    expect(text()).toContain('Waiting for Ann to deal');
    expect(labels()).not.toContain('Deal');
    await tell(seated({ phase: 'your-turn' }));
    expect(text()).toContain('The table');
  });

  it('lets whoever has opened it deal, and take somebody off after a question', async () => {
    const people = [friend('Ann', { isHost: true, isMe: true }), friend('Sam'), friend('Otis', { isBot: true })];
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
    await visit('#friends');
    await tell(seated({ company: company({ people, hasBegun: false }) }, { isHost: true }));
    await press('Deal');
    expect(game.deal).toHaveBeenCalledTimes(1);
    expect(labels().filter((label) => label.startsWith('Take'))).toEqual(['Take Sam off the table']);
    await press('Take Sam off the table');
    expect(game.remove).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTime(1000));
    await press('Remove Sam for good');
    expect(game.remove).toHaveBeenCalledWith('sam');
    vi.useRealTimers();
  });

  it('has nothing to deal while nobody else is there', async () => {
    const alone = company({ people: [friend('Ann', { isHost: true, isMe: true })], setup: { ...FIRST_SETUP, bots: 'none' }, hasBegun: false });
    await visit('#friends');
    await tell(seated({ company: alone }, { isHost: true }));
    expect(document.querySelector<HTMLButtonElement>('.fr-deal')?.disabled).toBe(true);
    expect(text()).toContain('Waiting for the first friend');
  });

  it('tells somebody who came during a hand when it is their turn to join in', async () => {
    const at = (place: 'next' | 'seated', waitingFor: readonly string[] = []) => company({ people: [friend('Ann', { isHost: true }), friend('Sam', { isMe: true, place })], waitingFor });
    await visit('#friends');
    await tell(seated({ company: at('next') }));
    expect(text()).toContain('A hand is being played');
    await tell(seated({ company: at('seated', ['Ann']) }));
    expect(text()).toContain('Waiting for Ann');
    expect(text()).not.toContain('Waiting for Ann to deal');
  });

  it('works without a link', async () => {
    await visit('#friends');
    await tell(seated({}));
    expect(text()).toContain('Friends open this page and enter the code.');
    expect(labels()).toContain('Copy the code');
  });
});
