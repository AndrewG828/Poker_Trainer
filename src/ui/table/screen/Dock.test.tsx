// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionState } from '@/game/types';
import { playHand } from '@/poker/testing';
import { changeSettings, DEFAULT_SETTINGS } from '@/store/settings';
import { Dock } from './Dock';
import { sessionWith } from './testing';
import { useKeptFocus } from './useKeptFocus';

const played = vi.hoisted((): string[] => []);
const shown = vi.hoisted((): { state: unknown } => ({ state: null }));
vi.mock('@/game/app', () => ({ session: { get: () => shown.state, act: ({ kind }: { readonly kind: string }) => played.push(kind) } }));

const THREE = [20_000, 20_000, 20_000];
const FREE = sessionWith(playHand(THREE, 'c c x | x x'));
const FACING = sessionWith(playHand(THREE, 'c c x | 600 f'));
const THEIR_TURN = sessionWith(playHand(THREE, 'c c x | x x x |'));
const OVER = sessionWith(playHand(THREE, 'c c x | 600 f f'));

const nothing = () => {};
let root: Root;

function Page({ state, isCovered }: { readonly state: SessionState; readonly isCovered: boolean }) {
  useKeptFocus();
  return (
    <>
      <Dock
        state={state}
        units={{ units: 'bb', bb: 200 }}
        verdict={null}
        isSkipping={false}
        isCovered={isCovered}
        isWaiting={false}
        autoNext={undefined}
        onSkip={nothing}
        onReview={nothing}
        onDecision={nothing}
        onNext={() => played.push('next')}
        onEndPractice={() => played.push('back')}
        onRebuy={nothing}
        onLeave={nothing}
      />
      {isCovered && <section className="rv-card" aria-label="Review" tabIndex={-1} />}
    </>
  );
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: nothing, removeEventListener: nothing }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'], now: 1000 });
  vi.spyOn(Event.prototype, 'timeStamp', 'get').mockImplementation(() => performance.now());
  changeSettings(DEFAULT_SETTINGS);
  played.length = 0;
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.body.firstElementChild as HTMLElement);
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
const show = async (state: SessionState, isCovered = false) => {
  shown.state = state;
  await act(async () => root.render(<Page state={state} isCovered={isCovered} />));
  await wait(1000);
};
const button = (name: RegExp): HTMLButtonElement => {
  const found = [...document.querySelectorAll<HTMLButtonElement>('.dock-panel:not([data-leaving]) button')].find(({ textContent }) => name.test(textContent ?? ''));
  if (!found) throw new Error(`no button says ${name}`);
  return found;
};
const key = (name: string) => act(async () => void (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })));
const pressByScreenReader = async (name: RegExp) => {
  act(() => button(name).click());
  await wait(0);
};
const touch = async (el: HTMLElement) => {
  for (const type of ['pointerdown', 'pointerup', 'click']) act(() => el.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true }), { pointerId: 1 })));
  await wait(0);
};
const said = () => document.querySelector('.dock [role="status"]')?.textContent;
const place = () => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName;

describe('a press that has to be repeated', () => {
  it('says so aloud, and waits for whoever has to listen', async () => {
    for (const press of [() => key('f'), () => pressByScreenReader(/^Fold/)]) {
      await show(FREE);
      expect(said()).toBe('');
      await press();
      expect(said()).toBe('Checking is free. Press again to fold.');
      await wait(9000);
      expect(said()).not.toBe('');
      await wait(2000);
      expect(said()).toBe('');
      expect(played).toEqual([]);
    }
  });

  it('counts when it is repeated in that time', async () => {
    await show(FREE);
    await pressByScreenReader(/^Fold/);
    await wait(8000);
    await pressByScreenReader(/^Fold/);
    expect(played).toEqual(['fold']);
  });

  it('is forgotten soon after a finger, which may have slipped', async () => {
    await show(FREE);
    await touch(button(/^Fold/));
    expect(said()).not.toBe('');
    await wait(2500);
    expect(said()).toBe('');
  });
});

describe('the focus of the keyboard', () => {
  it('stays at the buttons from one turn to the next', async () => {
    await show(FACING);
    act(() => button(/^Call/).focus());
    await show(THEIR_TURN);
    expect(document.activeElement?.closest('.dock')).not.toBeNull();
    await show(FREE);
    expect(place()).toBe('Your move');
    await show(OVER);
    expect(place()).toBe('What next');
    expect(document.activeElement?.compareDocumentPosition(button(/^Next hand/))).toBe(Node.DOCUMENT_POSITION_CONTAINED_BY | Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('presses nothing at the place it was moved to', async () => {
    await show(FACING);
    act(() => button(/^Call/).focus());
    await show(FREE);
    await key('Enter');
    await key(' ');
    await wait(100);
    expect(played).toEqual([]);
    expect(said()).toBe('');
  });

  it('goes to the slider that a key or a screen reader opened, not one that a finger did', async () => {
    const exact = () => document.querySelector<HTMLButtonElement>('.dock-panel:not([data-leaving]) [aria-label="Set the exact size"]')!;
    await show(FREE);
    act(() => exact().focus());
    act(() => exact().click());
    await wait(0);
    expect(document.activeElement?.getAttribute('role')).toBe('slider');
    await wait(1000);
    await key('Escape');
    expect(place()).toBe('Your move');
    await wait(1000);
    act(() => (document.activeElement as HTMLElement).blur());
    await touch(exact());
    expect(document.querySelector('.dock-panel:not([data-leaving]) [role=slider]')).not.toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it('goes to the review that covers the buttons, and back', async () => {
    await show(FACING);
    act(() => button(/^Call/).focus());
    await show(OVER, true);
    expect(place()).toBe('Review');
    await show(OVER);
    expect(place()).toBe('What next');
  });

  it('is left alone while it is somewhere else', async () => {
    await show(FACING);
    await show(FREE);
    expect(document.activeElement).toBe(document.body);
  });
});

describe('after practice', () => {
  const choices = () => [...document.querySelectorAll('.dock-panel:not([data-leaving]) [aria-label="What next"] button .k-btn-label')].map(({ textContent }) => textContent);

  it('leads to the next hand, or back to the hand that is over', async () => {
    await show({ ...OVER, practice: { decision: 0 } });
    expect(choices()).toEqual(['Back to the hand', 'Next hand']);
    await key(' ');
    expect(played).toEqual(['next']);
  });

  it('promises no next hand to a player without chips', async () => {
    await show({ ...OVER, practice: { decision: 0 }, isOutOfChips: true });
    expect(choices()).toEqual(['Back to the hand']);
    await key(' ');
    expect(played).toEqual(['back']);
  });
});
