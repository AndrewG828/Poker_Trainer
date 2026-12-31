// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sampleScript, sampleSession } from '@/store/testing';
import type { SavedSession } from '@/store/types';
import { PLACES } from './seats';
import { FIRST_TABLE } from './setup';

const game = vi.hoisted(() => ({ open: vi.fn(), resume: vi.fn(), init: vi.fn() }));
vi.mock('@/game/app', async () => {
  const { createStore } = await import('@/store/createStore');
  const { loadFriends } = await import('@/online/saved');
  const table = createStore({ stage: 'none', code: null, isHost: false, trouble: null, left: loadFriends().table?.code ?? null });
  return { session: { open: game.open, resume: game.resume }, brain: { init: game.init }, friends: { ...table, leave: () => table.set({ ...table.get(), stage: 'none', left: null }) } };
});
vi.mock('@/ui/table/TableScreen', () => ({ default: () => null }));
vi.mock('@/game/sound', () => ({ sound: { unlock: () => {}, play: () => {} } }));

const TABLE = { width: 330, height: 157 };
let root: Root | null = null;

/** The lobby in a browser that remembers what the last visit left. */
async function visit() {
  act(() => root?.unmount());
  vi.resetModules();
  const [{ default: LobbyScreen }, { ToastHost }] = await Promise.all([import('./LobbyScreen'), import('@/ui/kit')]);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.body.firstElementChild as HTMLElement);
  await act(async () => root?.render(<><LobbyScreen /><ToastHost /></>));
}

const store = (key: string, data: unknown) => localStorage.setItem(`poker-trainer.${key}`, JSON.stringify({ v: 1, data }));
const has = (balance: number, table: SavedSession | null = null) =>
  store('wallet', { balance, reloads: 0, reloaded: 0, moving: 0, stake: table ? table.stacks[0] : 0, table });
const wants = (changes: Partial<typeof FIRST_TABLE> = {}) => store('lobby', { ...FIRST_TABLE, ...changes });

const button = (name: RegExp) => {
  const found = [...document.querySelectorAll<HTMLElement>('button, [role="radio"]')].find((el) => name.test((el.getAttribute('aria-label') ?? el.textContent ?? '').trim()));
  if (!found) throw new Error(`No button like ${name}`);
  return found;
};
const press = (name: RegExp) => act(async () => button(name).click());
/** Longer than a double tap lasts. Only the clock moves, nothing has to wait. */
const later = () => act(() => void vi.advanceTimersByTime(600));
const text = () => document.body.textContent ?? '';
const count = () => document.querySelector('.l-count')?.textContent;

/** A finger on the drawn table: down on the first chair, along the others, and up. */
function stroke(chairs: readonly number[]) {
  const table = document.querySelector('.l-table-live') as HTMLElement;
  const at = (chair: number) => ({ clientX: (PLACES[chair].x / 100) * TABLE.width, clientY: (PLACES[chair].y / 100) * TABLE.height, bubbles: true, button: 0, pointerId: 1 });
  act(() => {
    table.dispatchEvent(new PointerEvent('pointerdown', at(chairs[0])));
    for (const chair of chairs.slice(1)) table.dispatchEvent(new PointerEvent('pointermove', at(chair)));
    table.dispatchEvent(new PointerEvent('pointerup', at(chairs[chairs.length - 1])));
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance'] });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.animate = () => ({}) as Animation;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.scrollTo = () => {};
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, TABLE.width, TABLE.height));
  localStorage.clear();
  location.hash = '#play';
  game.open.mockReset().mockResolvedValue(undefined);
  game.resume.mockReset().mockResolvedValue(undefined);
  game.init.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the first visit', () => {
  it('needs one tap to sit down, and two fast ones buy only one seat', async () => {
    await visit();
    await act(async () => {
      button(/^Sit down/).click();
      button(/^Sit down/).click();
    });
    expect(game.open.mock.calls).toEqual([[FIRST_TABLE]]);
    expect(location.hash).toBe('#table');
  });

  it('ignores taps while the table is still loading, but not after coming back', async () => {
    await visit();
    await press(/^Sit down/);
    await press(/^Sit down/);
    expect(game.open).toHaveBeenCalledTimes(1);
    location.hash = '#play';
    await press(/^Sit down/);
    expect(game.open).toHaveBeenCalledTimes(2);
  });

  it('says that the table is coming when it takes a moment', async () => {
    let arrive = () => {};
    game.open.mockReturnValueOnce(new Promise<void>((resolve) => (arrive = resolve)));
    await visit();
    await press(/^Sit down/);
    expect(button(/^Sit down/)).toBeTruthy();
    await vi.waitFor(async () => {
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
      expect(button(/^Getting your table ready$/)).toBeTruthy();
    });
    await act(async () => arrive());
    expect(location.hash).toBe('#table');
  });

  it('is over once somebody has looked at the setup', async () => {
    await visit();
    expect(text()).not.toContain('Bankroll');
    await press(/^Choose the table$/);
    expect(text()).toContain('Bankroll');
    await visit();
    expect(text()).toContain('Bankroll');
  });

  it('hands the focus to the setup, whose first button is then one Tab away', async () => {
    await visit();
    expect(document.activeElement).toBe(document.body);
    button(/^Choose the table$/).focus();
    await press(/^Choose the table$/);
    expect(document.activeElement).toBe(document.querySelector('.l [data-scroller]'));
    await visit();
    expect(document.activeElement).toBe(document.body);
  });

  it('is over once somebody has sat down', async () => {
    await visit();
    await press(/^Sit down/);
    await visit();
    expect(text()).toContain('Bankroll');
  });
});

it('shows the rules to somebody who is new to poker, with the way to the first hand at their end', async () => {
  await visit();
  const [{ settings }] = await Promise.all([import('@/store/settings'), import('@/ui/help/HelpSheet')]);
  await press(/^I am new to poker$/);
  expect(settings.get().level).toBe('beginner');
  const rules = document.querySelector('[role="dialog"]');
  expect(rules?.textContent).toContain('When it is your turn');
  const sit = [...(rules?.querySelectorAll('button') ?? [])].find((el) => /^Sit down/.test(el.textContent));
  await act(async () => sit?.click());
  expect(game.open.mock.calls).toEqual([[FIRST_TABLE]]);
  expect(location.hash).toBe('#table');
});

describe('a new table', () => {
  it('says that adaptive bots use the habits of the player only while they may', async () => {
    wants();
    await visit();
    const { changeSettings } = await import('@/store/settings');
    expect(button(/^Opponents/).textContent).toContain('leans on your habits');
    act(() => changeSettings({ exploit: 0 }));
    expect(button(/^Opponents/).textContent).toContain('Your habits are ignored');
    act(() => changeSettings({ exploit: 0.1 }));
    expect(button(/^Opponents/).textContent).toContain('leans on your habits');
  });

  it('remembers what was chosen', async () => {
    wants();
    await visit();
    await press(/^3 players$/);
    await press(/^50 big blinds$/);
    await visit();
    expect(count()).toBe('3');
    await press(/^Sit down · \$100$/);
    expect(game.open.mock.calls).toEqual([[{ ...FIRST_TABLE, players: 3, depth: 50 }]]);
  });

  it('fills and empties chairs by tap', async () => {
    wants({ players: 2 });
    await visit();
    stroke([2]);
    expect(count()).toBe('3');
    stroke([6]);
    expect(count()).toBe('4');
    stroke([2]);
    expect(count()).toBe('3');
  });

  it('fills every chair the finger passes, and only empties when it began on a taken one', async () => {
    wants({ players: 2 });
    await visit();
    stroke([1, 2, 3, 4, 5, 6, 7]);
    expect(count()).toBe('8');
    stroke([7, 1]); // along the near side, over your own chair
    expect(count()).toBe('6');
    stroke([0, 4]); // your own chair does not start anything
    expect(count()).toBe('6');
  });

  it('says why when the table does not open, and lets the player try again', async () => {
    wants();
    game.open.mockRejectedValueOnce(new Error('You need $200 to sit down here, and you have $150.'));
    await visit();
    await press(/^Sit down/);
    expect(document.querySelector('.k-toasts')?.textContent).toContain('you have $150');
    expect(location.hash).toBe('#play');
    later();
    await press(/^Sit down/);
    expect(game.open).toHaveBeenCalledTimes(2);
    expect(location.hash).toBe('#table');
  });

  it('offers what the money can pay, and comes back to the wish after a top-up', async () => {
    wants({ bb: 1000 });
    has(30_000);
    await visit();
    expect(button(/^Sit down/).textContent).toBe('Sit down · $200');
    await press(/^Top up$/);
    expect(button(/^Sit down/).textContent).toBe('Sit down · $1,000');
  });

  it('fills up the bankroll with the same button when nothing can be paid', async () => {
    wants();
    has(3000);
    await visit();
    await press(/^Fill up to \$10,000/);
    expect(button(/^Sit down/).textContent).toBe('Sit down · $200');
    await press(/^Sit down/); // the second half of a double tap
    expect(game.open).not.toHaveBeenCalled();
    later();
    await press(/^Sit down/);
    expect(game.open).toHaveBeenCalledTimes(1);
  });
});

it('gets the engine ready for the table that comes next: the open one, or else one like the last', async () => {
  const asked = async () => {
    await visit();
    await vi.waitFor(() => expect(game.init).toHaveBeenCalled(), 3000);
    return game.init.mock.lastCall?.[1];
  };
  wants({ players: 2, depth: 200 });
  expect(await asked()).toMatchObject({ players: 2, depth: 200 });

  game.init.mockClear();
  has(900_000, sampleSession({ stacks: [100_000, 100_000, 100_000] }));
  expect(await asked()).toMatchObject({ players: 3 });
});

describe('the coach', () => {
  const said = () => document.querySelector('.l-coach')?.textContent;

  it('is silent until it has read the hands, and then has a tip for somebody who has none', async () => {
    wants();
    await visit();
    expect(said()).toBe('');
    await vi.waitFor(async () => {
      await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
      expect(said()).toMatch(/^Tip of the day/);
    });
  });
});

describe('an open table', () => {
  const stacks = [100_000, 100_000, 100_000];
  const between = sampleSession({ stacks });
  const running = sampleSession({ stacks, script: sampleScript('h', stacks) }); // the player has $10 in the pot

  it('goes on with one tap', async () => {
    has(900_000, between);
    await visit();
    await press(/^Continue$/);
    expect(location.hash).toBe('#table');
    await vi.waitFor(() => expect(game.resume).toHaveBeenCalledTimes(1));
  });

  it('is left without a question between two hands', async () => {
    wants();
    has(900_000, between);
    await visit();
    await press(/^New table/);
    expect(game.open).toHaveBeenCalledTimes(1);
  });

  it('asks before chips stay in a pot, and forgets the question after a while', async () => {
    wants();
    has(900_000, running);
    await visit();
    vi.useFakeTimers();
    await press(/^New table/);
    expect(button(/^Give up the hand/).textContent).toContain('$10 stays in the pot');
    act(() => void vi.advanceTimersByTime(4100));
    await press(/^New table/);
    await press(/^Give up the hand/); // the second half of a double tap: nobody can have read the question
    expect(game.open).not.toHaveBeenCalled();
    later();
    await press(/^Give up the hand/);
    expect(game.open).toHaveBeenCalledTimes(1);
  });
});

describe('a table with friends', () => {
  const left = () => store('friends', { key: '0'.repeat(32), name: 'Sam', setup: null, table: { code: 'KXY42', host: 'ann', book: null, seenAt: Date.now() } });
  const has = (name: RegExp) => [...document.querySelectorAll('button')].some((el) => name.test(el.textContent ?? ''));

  it('is one tap away, also on the first visit', async () => {
    for (const isNew of [true, false]) {
      if (!isNew) wants();
      await visit();
      expect(document.querySelector('a[aria-label="Play with friends"]')?.getAttribute('href')).toBe('#friends');
    }
  });

  it('that was left comes first, and is left for good after a question', async () => {
    wants();
    left();
    await visit();
    expect(document.querySelector('a[aria-label="Play with friends"]')).toBeNull();
    await press(/^Leave$/);
    expect(text()).toContain('Leave the table?');
    await press(/^Leave$/);
    await vi.waitFor(async () => {
      await later();
      expect(text()).not.toContain('Leave the table?');
    });
    expect(document.querySelector('a[aria-label="Play with friends"]')).not.toBeNull();
  });

  it('that is open is the only one to go to', async () => {
    wants();
    await visit();
    const [{ friends }, { follow }] = await Promise.all([import('@/game/app'), import('@/ui/friends/table')]);
    act(() => {
      (friends as unknown as { set(now: object): void }).set({ stage: 'open', code: 'KXY42', isHost: true, trouble: null, left: 'KXY42' });
      follow(friends);
    });
    expect(has(/^Sit down/)).toBe(false);
    await press(/^Go back$/);
    expect(location.hash).toBe('#friends/KXY42');
  });
});
