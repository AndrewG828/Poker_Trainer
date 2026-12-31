// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionState } from '@/game/types';
import { playHand } from '@/poker/testing';
import { changeSettings, DEFAULT_SETTINGS } from '@/store/settings';
import { company } from '@/ui/friends/testing';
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

const [ann, sam] = company().people;
/** The hand is over at a table with friends. */
const together = (more: Parameters<typeof company>[0]) => ({ ...OVER, company: company(more) });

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
        onDeal={() => played.push('deal')}
        onBack={() => played.push('here')}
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

describe('a question that is answered with Enter', () => {
  it('takes the focus from a button elsewhere that was reached with Tab', async () => {
    const gear = document.body.appendChild(document.createElement('button'));
    vi.spyOn(gear, 'matches').mockImplementation((selector) => selector === ':focus-visible' || Element.prototype.matches.call(gear, selector));
    await show(FACING);
    act(() => gear.focus());
    await key('a');
    expect(said()).toContain('Press again');
    expect(place()).toBe('Your move');
    await key('Enter');
    expect(played).toEqual(['raise']);
  });

  it('leaves the focus alone when a finger has asked', async () => {
    await show(FREE);
    await touch(button(/^Fold/));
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

describe('a table with friends', () => {
  const panel = () => document.querySelector('.dock-panel:not([data-leaving])')?.textContent ?? '';
  const status = () => [...document.querySelectorAll('[role="status"]')].map(({ textContent }) => textContent).join('');

  it('goes on once everybody has seen enough, and says whom it waits for', async () => {
    await show(together({ waitingFor: ['Ann'] }));
    await pressByScreenReader(/^Next hand/);
    expect(played).toEqual(['next']);
    await show(together({ isReady: true, waitingFor: ['Ann'], nextAt: performance.now() + 45_000 }));
    expect(panel()).toContain('Waiting for Ann');
    expect(panel()).not.toMatch(/Next hand|Deal now/);
    await show(together({ isReady: true }));
    expect(panel()).toContain('The next hand is coming');
  });

  it('lets whoever has opened it deal without waiting', async () => {
    const people = [{ ...ann, isHost: false }, { ...sam, isHost: true }];
    await show(together({ people, isReady: true, waitingFor: ['Ann'] }));
    expect(button(/^Deal now/).textContent).toContain('Waiting for Ann');
    await pressByScreenReader(/^Deal now/);
    expect(played).toEqual(['deal']);
  });

  it('does not take the second half of a double tap for "Deal now"', async () => {
    const people = [{ ...ann, isHost: false }, { ...sam, isHost: true }];
    await show(together({ people, waitingFor: ['Ann'] }));
    const tapAgainAfter = async (ms: number) => {
      played.length = 0;
      await show(together({ people, waitingFor: ['Ann'] }));
      act(() => root.render(<Page state={together({ people, isReady: true, waitingFor: ['Ann'] })} isCovered={false} />));
      await wait(ms);
      await pressByScreenReader(/^Deal now/);
    };
    for (const ms of [120, 320, 550]) {
      await tapAgainAfter(ms);
      expect(played).toEqual([]);
    }
    await tapAgainAfter(650);
    expect(played).toEqual(['deal']);
  });

  it('offers no "Deal now" while the line is cut', async () => {
    const people = [{ ...ann, isHost: false }, { ...sam, isHost: true }];
    await show(together({ people, isReady: true, waitingFor: ['Ann'], isConnected: false }));
    expect(panel()).toContain('Waiting for Ann');
    expect(panel()).not.toContain('Deal now');
  });

  it('asks somebody who was away whether they are back, in every phase', async () => {
    const people = [ann, { ...sam, place: 'away' as const }];
    for (const state of [OVER, THEIR_TURN]) {
      played.length = 0;
      await show({ ...state, company: company({ people }) });
      expect(panel()).toContain('You let a turn pass');
      await pressByScreenReader(/^I’m back/);
      expect(played).toEqual(['here']);
    }
  });

  it('stays as it was until the dealer has heard the answer', async () => {
    await show({ ...FACING, company: company() });
    const before = panel();
    await show({ ...THEIR_TURN, phase: 'playing', company: company({ isAnswering: true }) });
    expect(panel()).toBe(before);
    expect(document.querySelector('.dock')?.hasAttribute('data-answering')).toBe(true);
    await show({ ...THEIR_TURN, company: company() });
    expect(panel()).not.toBe(before);
    expect(document.querySelector('.dock')?.hasAttribute('data-answering')).toBe(false);
  });

  it('shows the time only when it runs out, and says it three times', async () => {
    const clock = () => document.querySelector('.dock-clock')?.textContent;
    await show({ ...FACING, company: company({ turnEndsAt: performance.now() + 61_000 }) });
    await wait(39_000);
    expect(clock()).toBeUndefined();
    const said = new Set<string>();
    for (let step = 0; step < 22 * 4; step++) {
      await wait(250);
      if (status()) said.add(status());
    }
    expect(clock()).toBe('0');
    expect([...said]).toEqual(['20 seconds left', '10 seconds left', '5 seconds left']);
    await show({ ...THEIR_TURN, company: company() });
    expect(clock()).toBeUndefined();
  });
});
