// @vitest-environment jsdom
import { act } from 'react';
import type { ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HandReview } from '@/coach/types';
import type { Company, SessionState } from '@/game/types';
import { playHand } from '@/poker/testing';
import { ROSTER } from '@/store/bots';
import { changeSettings, DEFAULT_SETTINGS } from '@/store/settings';
import type { Bot } from '@/store/types';
import { company } from '@/ui/friends/testing';
import { ToastHost } from '@/ui/kit';
import type { FeltProps } from '../types';
import { OpenTable } from './OpenTable';
import { judged, sessionWith } from './testing';
import type { TopBar } from './TopBar';

const played = vi.hoisted((): string[] => []);
vi.mock('@/game/app', async () => {
  const { createStore } = await import('@/store/createStore');
  const session = { get: () => ({}), next: () => played.push('next'), skip: () => played.push('skip') };
  return { session, friends: { ...createStore({ stage: 'open', invitation: null }), remove: () => {} } };
});
vi.mock('../Felt', () => ({
  Felt: ({ bots, onSeat }: FeltProps) =>
    bots.map(({ id }, at) => (
      <button key={id} aria-label={`Seat of ${id}`} onClick={() => onSeat?.(at + 1)}>
        {id}
      </button>
    )),
}));
vi.mock('./TopBar', () => ({
  TopBar: ({ onLeave, onPeople }: ComponentProps<typeof TopBar>) => (
    <>
      <button onClick={onPeople}>Who is here</button>
      <button onClick={onLeave}>Get up</button>
    </>
  ),
}));
vi.mock('@/ui/review/ReviewCard', () => ({ ReviewCard: ({ onAll }: { readonly onAll: (at: number) => void }) => <button className="rv-card" aria-label="All streets" onClick={() => onAll(0)} /> }));
vi.mock('@/ui/review/ReviewSheet', () => ({ ReviewSheet: ({ open }: { readonly open: boolean }) => open && <p>Hand review</p> }));
vi.mock('@/ui/review/HintCard', () => ({ HintCard: () => null }));

const STACK = 20_000;
const person = (name: string): Bot => ({ ...ROSTER[0], id: name.toLowerCase(), name, person: true });
const [ANN, CLEO] = [person('Ann'), person('Cleo')];
const [ann, sam] = company().people;
const AWAY = [ann, { ...sam, place: 'away' as const }];
const REVIEW = { handId: 'test', decisions: [judged(0, { grade: 'mistake', free: false })], focus: 0 } as unknown as HandReview;

type More = Partial<Omit<SessionState, 'company'>> & { readonly company?: Partial<Company> };
const table = (players: number, line: string, bots: readonly Bot[], { company: news, ...more }: More = {}) => sessionWith(playHand(Array(players).fill(STACK), line), { bots, company: company(news), ...more });
const theirTurn = (more?: More) => table(3, 'c c x | x x x |', [ANN, CLEO], more);
const myTurn = (more?: More) => table(3, 'c c x | 600 f', [ANN, CLEO], more);
const over = (more?: More) => table(3, 'c c x | 600 f f', [ANN, CLEO], { review: REVIEW, ...more });

const together = { leave: () => {}, comeBack: () => played.push('here'), deal: () => {} };
let root: Root;
let said: string[];

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Object.defineProperty(HTMLElement.prototype, 'inert', {
    configurable: true,
    get(this: HTMLElement) {
      return this.hasAttribute('inert');
    },
    set(this: HTMLElement, isInert: boolean) {
      this.toggleAttribute('inert', isInert);
    },
  });
  Element.prototype.animate = () => ({}) as Animation;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'], now: 1000 });
  vi.spyOn(Event.prototype, 'timeStamp', 'get').mockImplementation(() => performance.now());
  changeSettings(DEFAULT_SETTINGS);
  played.length = 0;
  said = [];
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.body.firstElementChild as HTMLElement);
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const toastNow = () => document.querySelector('.k-toast:not([data-closed])')?.textContent;
const wait = async (ms: number) => {
  for (let left = ms; left > 0; left -= 250) {
    await act(async () => void vi.advanceTimersByTime(Math.min(250, left)));
    const news = toastNow();
    if (news && news !== said.at(-1)) said.push(news);
  }
};
const show = async (state: SessionState) => {
  await act(async () =>
    root.render(
      <>
        <OpenTable state={state} setup={state.setup!} together={together} />
        <ToastHost />
      </>,
    ),
  );
  await wait(1000);
};
const button = (name: RegExp) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((el) => !el.closest('[data-leaving], [data-closed]') && name.test(el.getAttribute('aria-label') ?? el.textContent ?? ''));
const press = async (name: RegExp) => {
  act(() => button(name)!.click());
  await wait(500);
};
const key = (name: string) => act(async () => void document.body.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })));
const sheet = () => document.querySelector('.k-sheet:not([data-closed]) h2')?.textContent;
const isCardOpen = () => document.querySelector('.rv-card:not([data-closed])') !== null;

describe('the next hand that comes by itself', () => {
  it('waits while the settings lie over the table, and then for the review', async () => {
    changeSettings({ autoNext: true });
    const app = document.querySelector<HTMLElement>('#root')!;
    app.inert = true;
    await show(over({ company: undefined }));
    await wait(9000);
    expect([played, isCardOpen()]).toEqual([[], false]);
    app.inert = false;
    await wait(9000);
    expect([played, isCardOpen()]).toEqual([[], true]);
  });
});

describe('the sheet about an opponent', () => {
  it('does not matter any more once it was closed, however few play the next hand', async () => {
    await show(theirTurn());
    await press(/^Seat of cleo/);
    expect(sheet()).toContain('Cleo');
    await press(/^Close/);
    expect(sheet()).toBeUndefined();
    await show(table(2, 'c', [ANN]));
    expect(button(/^Seat of ann/)).toBeDefined();
  });

  it('stays with the person when somebody sits down in between', async () => {
    await show(table(2, 'c', [CLEO]));
    await press(/^Seat of cleo/);
    await show(theirTurn());
    expect(sheet()).toContain('Cleo');
  });

  it('is closed for good when the person has left', async () => {
    await show(theirTurn());
    await press(/^Seat of cleo/);
    await show(table(2, 'c', [ANN]));
    expect(sheet()).toBeUndefined();
    await show(theirTurn());
    expect(sheet()).toBeUndefined();
  });
});

describe('the own turn at a table with friends', () => {
  it('closes what only shows something', async () => {
    for (const open of [/^Who is here/, /^Seat of ann/]) {
      await show(theirTurn());
      await press(open);
      expect(sheet()).toBeDefined();
      await show(myTurn());
      expect(sheet()).toBeUndefined();
    }
    expect(said).toEqual([]);
  });

  it('is told over a question, and once more when the time runs out', async () => {
    await show(theirTurn());
    await press(/^Get up/);
    expect(sheet()).toBe('Leave the table?');
    await show(myTurn({ company: { turnEndsAt: performance.now() + 60_000 } }));
    expect(sheet()).toBe('Leave the table?');
    await wait(59_000);
    expect(said).toEqual(['Your turn', 'Your turn: 20 seconds left']);
  });

  it('needs no words while the dock is in sight', async () => {
    await show(myTurn({ company: { turnEndsAt: performance.now() + 60_000 } }));
    await wait(59_000);
    expect(said).toEqual([]);
  });
});

describe('the review card', () => {
  it('waits until an open sheet is closed', async () => {
    await show(theirTurn());
    await press(/^Who is here/);
    await show(over());
    expect(sheet()).toBe('At the table');
    expect(isCardOpen()).toBe(false);
    await press(/^Close/);
    expect(isCardOpen()).toBe(true);
  });

  it('waits for the settings as well, which are not a part of the table', async () => {
    const app = document.getElementById('root')!;
    app.inert = true;
    await show(over());
    expect(isCardOpen()).toBe(false);
    app.inert = false;
    await wait(500);
    expect(isCardOpen()).toBe(true);
  });

  it('stays where it is when a sheet is opened over it', async () => {
    await show(over());
    expect(isCardOpen()).toBe(true);
    await press(/^Seat of ann/);
    expect(isCardOpen()).toBe(true);
  });

  it('leaves the dock to somebody who has let a turn pass, before and after they are back', async () => {
    await show(over({ company: { people: AWAY } }));
    expect(isCardOpen()).toBe(false);
    await press(/^I’m back/);
    expect(played).toEqual(['next']);
    await show(over({ company: { isReady: true, waitingFor: ['Ann'] } }));
    expect(isCardOpen()).toBe(false);
    await press(/^Review/);
    expect(isCardOpen()).toBe(true);
  });
});

it('has one key for coming back in the middle of a hand', async () => {
  await show(myTurn());
  await show(theirTurn({ company: { people: AWAY } }));
  await key(' ');
  expect(played).toEqual(['here']);
});

describe('the next hand', () => {
  const NOTICE = 'The next hand comes in 10 seconds';
  const readingUntil = (nextAt: number | null) => show(over({ company: { nextAt, waitingFor: ['Ann'] } }));

  it('is announced once to whoever reads, however often its time is told', async () => {
    const nextAt = performance.now() + 45_000;
    for (const late of [0, 120, -200, 90, 260, -60]) {
      await readingUntil(nextAt + late);
      if (late === -200) await press(/^All streets/);
      await wait(6500);
    }
    expect(performance.now()).toBeGreaterThan(nextAt - 1000);
    expect(said).toEqual([NOTICE]);
  });

  it('is announced again for the hand after it', async () => {
    for (let hand = 0; hand < 2; hand++) {
      await readingUntil(performance.now() + 45_000);
      await wait(44_000);
      await show(theirTurn());
      await wait(1000);
      said.push('dealt');
    }
    expect(said).toEqual([NOTICE, 'dealt', NOTICE, 'dealt']);
  });

  it('comes without a word when everybody is ready', async () => {
    await readingUntil(performance.now() + 45_000);
    await wait(20_000);
    await show(theirTurn());
    await wait(40_000);
    expect(said).toEqual([]);
  });

  it('comes without a word when nobody reads', async () => {
    changeSettings({ autoReview: 'off' });
    await readingUntil(performance.now() + 45_000);
    await wait(44_000);
    expect(said).toEqual([]);
  });
});
