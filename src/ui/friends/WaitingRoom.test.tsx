// @vitest-environment jsdom
import { act } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Company, SessionState } from '@/game/types';
import type { FriendsSession } from '@/online/player';
import { createStore } from '@/store/createStore';
import { FriendsTable } from './FriendsTable';
import { People } from './People';
import { company, friend } from './testing';
import { WaitingRoom } from './WaitingRoom';

vi.mock('@/game/app', async () => {
  const { createStore: create } = await import('@/store/createStore');
  return { friends: { ...create({ stage: 'open', invitation: null }), deal: () => {}, remove: () => {} }, session: {} };
});
vi.mock('@/game/sound', () => ({ sound: { unlock: () => {}, play: () => {} } }));
vi.mock('@/ui/table/screen/OpenTable', () => ({ OpenTable: () => <section className="dock" aria-label="Your decision" tabIndex={-1} /> }));

const ann = friend('Ann', { isHost: true, isMe: true });
const bob = friend('Bob');
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.animate = () => ({}) as Animation;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.body.firstElementChild as HTMLElement);
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const show = (page: ReactNode) => act(async () => root.render(page));
const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
const spoken = () => [...document.querySelectorAll('[role="status"]')].map(({ textContent }) => textContent).join('');

describe('the room before the first hand', () => {
  const room = (more: Partial<Company>) => show(<WaitingRoom company={company({ hasBegun: false, ...more })} onLeave={() => {}} />);

  it('tells whoever has opened it that somebody has come, and nothing before it knows anybody', async () => {
    await room({ people: [] });
    expect(spoken()).toBe('');
    await room({ people: [ann] });
    expect(spoken()).toBe('');
    await room({ people: [ann, bob] });
    expect(spoken()).toBe('Bob is at the table');
  });

  it('takes no press for a hand that cannot be dealt yet', async () => {
    const deal = () => document.querySelector<HTMLButtonElement>('.fr-deal')!;
    await room({ people: [ann, bob], isConnected: false });
    expect([deal().disabled, deal().textContent]).toEqual([true, 'DealConnecting again…']);
    await room({ people: [ann, bob] });
    expect(deal().disabled).toBe(false);
  });
});

describe('the question before somebody is taken off the table', () => {
  const held = () => document.activeElement?.getAttribute('aria-label');
  const people = <People people={[ann, bob]} onRemove={() => {}} />;
  const button = () => document.querySelector<HTMLButtonElement>('.fr-person button')!;

  it('has the focus after a key, stands longer then, and gives the focus back', async () => {
    await show(people);
    button().focus();
    await act(async () => button().click());
    expect(held()).toBe('Remove Bob for good');
    await wait(9000);
    expect(held()).toBe('Remove Bob for good');
    await wait(1500);
    expect(held()).toBe('Take Bob off the table');
  });

  it('leaves the focus alone after a finger', async () => {
    await show(people);
    await act(async () => void button().dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })));
    expect(button().getAttribute('aria-label')).toBe('Remove Bob for good');
    expect(document.activeElement).toBe(document.body);
    await wait(4500);
    expect(button().getAttribute('aria-label')).toBe('Take Bob off the table');
  });
});

it('hands the focus on when the room becomes a table', async () => {
  const session = createStore({ phase: 'closed', setup: {}, company: company({ people: [ann, bob], hasBegun: false }) } as unknown as SessionState);
  await show(<FriendsTable session={session as unknown as FriendsSession} onLeave={() => {}} />);
  const room = document.activeElement;
  expect(room?.hasAttribute('data-scroller')).toBe(true);
  await act(async () => session.set({ ...session.get(), phase: 'playing' }));
  expect(document.activeElement?.className).toBe('dock');
});
