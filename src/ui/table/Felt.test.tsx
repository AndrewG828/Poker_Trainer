// @vitest-environment jsdom
import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tick } from '@/game/haptics';
import { pace, type Pace } from '@/game/pacing';
import { sound } from '@/game/sound';
import { timeline } from '@/game/timeline';
import { playHand } from '@/poker/testing';
import { viewAt } from '@/poker/view';
import { ROSTER } from '@/store/bots';
import { Felt } from './Felt';
import type { FeltProps } from './types';

/** Names of the opponents, in the order in which React drew them. */
const drawn = vi.hoisted((): string[] => []);
vi.mock('@/ui/kit', async (original) => ({
  ...(await original<typeof import('@/ui/kit')>()),
  Avatar: ({ name }: { readonly name: string }) => {
    drawn.push(name);
    return null;
  },
}));
vi.mock('@/game/haptics', async (original) => ({ ...(await original<typeof import('@/game/haptics')>()), tick: vi.fn() }));

const FULL = pace({ speed: 'normal', motion: 'full' });
const HAND = playHand([20_000, 20_000, 20_000, 20_000], 'f 600 c c | x x 800 c f | x x | x 5000 c', { button: 1, holes: ['Ah Kd'], board: 'Ks Qh 9c 2s Kc' });
const LAST = HAND.events.length;
/** The blinds are posted, and the player is the first to act. */
const HEADS_UP = (({ config, events }) => viewAt(config, events, 2))(playHand([20_000, 20_000], 'c x', { button: 0 }));
const view = (cursor: number) => viewAt(HAND.config, HAND.events, cursor);
const endOf = (cursor: number, p = FULL): number => timeline(cursor === 2 ? null : view(cursor - 1), view(cursor), p).end;

interface FakeAnimation {
  readonly target: Element;
  readonly frames: Keyframe[];
  readonly finish: () => void;
}

let root: Root;
let app: HTMLElement;
let size: { width: number; height: number };
let resize: (width: number, height: number) => void;
/** Every animation that still has a say in how something looks. */
let running: Set<FakeAnimation>;
const play = vi.spyOn(sound, 'play').mockImplementation(() => {});
const hush = vi.spyOn(sound, 'hush').mockImplementation(() => {});

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  vi.clearAllMocks();
  drawn.length = 0;
  // jsdom has neither a layout nor animations.
  size = { width: 390, height: 500 };
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => size.width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => size.height);
  vi.stubGlobal('ResizeObserver', class {
    constructor(tell: (entries: { contentRect: typeof size }[]) => void) {
      resize = (width, height) => act(() => tell([{ contentRect: { width, height } }]));
    }
    observe() {}
    disconnect() {}
  });
  running = new Set();
  Element.prototype.animate = function (frames, timing) {
    const { delay = 0, duration = 0, fill } = timing as KeyframeAnimationOptions;
    let finish = () => {};
    const finished = new Promise<void>((resolve) => {
      finish = () => {
        if (fill === 'backwards') running.delete(animation);
        resolve();
      };
    });
    const animation = { target: this, frames: frames as Keyframe[], finish, finished, cancel: () => running.delete(animation) };
    running.add(animation);
    setTimeout(finish, delay + Number(duration));
    return animation as unknown as Animation;
  };
  Element.prototype.getAnimations = function () {
    return [...running].filter(({ target }) => this.contains(target)) as unknown as Animation[];
  };
  app = document.createElement('div');
  document.body.append(app);
  root = createRoot(app);
});

afterEach(() => {
  act(() => root.unmount());
  app.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const show = (cursor: number, props: Partial<FeltProps> = {}) => act(() => root.render(<Felt view={view(cursor)} bots={ROSTER} pace={FULL} {...props} />));
const showStrict = (cursor: number, p: Pace | null = FULL) =>
  act(() =>
    root.render(
      <StrictMode>
        <Felt view={view(cursor)} bots={ROSTER} pace={p} />
      </StrictMode>,
    ),
  );
/** Lets time pass, and whatever waits for the end of an animation go on. */
const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
const played = (): string[] => play.mock.calls.map(([name]) => name);
const told = (): string | null | undefined => app.querySelector('[role="status"]')?.textContent;

describe('Felt', () => {
  it('waits until it knows how much room it has', () => {
    size = { width: 0, height: 0 };
    show(2);
    expect(app.querySelector('[role="status"]')).toBeNull();
    resize(390, 500);
    expect(app.querySelectorAll('[aria-label^="Bot"]')).toHaveLength(3);
  });

  it('makes a button of every opponent that says who sits there', async () => {
    const onSeat = vi.fn();
    show(4, { onSeat });
    await wait(endOf(4));
    const seats = [...app.querySelectorAll('button')];
    expect(seats.map((seat) => seat.getAttribute('aria-label'))).toEqual([
      'Bot 1, button, 97 big blinds, raised to 3',
      'Bot 2, small blind, 99.5 big blinds, thinking',
      'Bot 3, big blind, 99 big blinds',
    ]);
    act(() => seats[1].click());
    expect(onSeat.mock.calls).toEqual([[2]]);
    // About the player himself there is nothing to open.
    expect(app.querySelector('[role="img"][aria-label^="You"]')?.getAttribute('aria-label')).toBe('You, cutoff, 100 big blinds, folded, Ace of hearts and King of diamonds');
  });

  it('leaves out the seats under a card for the keyboard, not for a finger', async () => {
    const onSeat = vi.fn();
    const seats = () => [...app.querySelectorAll('button')];
    show(4, { onSeat });
    await wait(endOf(4));
    expect(seats().every(({ tabIndex }) => tabIndex === 0)).toBe(true);
    show(4, { onSeat, isCovered: true });
    expect(seats().map(({ tabIndex }) => tabIndex)).toEqual([-1, -1, -1]);
    act(() => seats()[0].click());
    expect(onSeat.mock.calls).toEqual([[1]]);
  });

  it('has nothing to press when nobody listens', () => {
    show(4);
    expect(app.querySelector('button')).toBeNull();
    expect(app.querySelectorAll('[role="img"][aria-label^="Bot"]')).toHaveLength(3);
  });

  it('tells in one sentence what happens', async () => {
    show(2, { pace: null });
    expect(told()).toMatch(/^New hand\. You are /);
    show(3, { pace: null });
    expect(told()).toBe('You fold.');
  });

  it('plays every sound once, however often React draws it', async () => {
    showStrict(2);
    await wait(endOf(2));
    vi.clearAllMocks();
    showStrict(3);
    showStrict(3);
    await wait(endOf(3) + 1000);
    showStrict(3);
    expect(played()).toEqual(['fold']);
    expect(hush).not.toHaveBeenCalled();
  });

  it('cuts off sounds and movements when the next view comes early', async () => {
    show(2);
    await wait(100);
    expect(running.size).toBeGreaterThan(8);
    play.mockClear();
    show(3);
    expect(hush).toHaveBeenCalledTimes(1);
    expect(played()).toEqual(['fold']);
    await wait(0);
    expect(running.size).toBeLessThan(4); // the fold alone
    await wait(endOf(3));
    expect(running.size).toBe(0);
  });

  it('calls the player once when he has to decide, as soon as everything lies still', async () => {
    expect(view(2).toAct).toBe(0);
    showStrict(2);
    await wait(endOf(2) - 20);
    expect(tick).not.toHaveBeenCalled();
    expect(played()).not.toContain('turn');
    await wait(40);
    showStrict(2);
    await wait(1000);
    expect(tick).toHaveBeenCalledTimes(1);
    expect(played().filter((name) => name === 'turn')).toHaveLength(1);
  });

  it('calls nobody in a replay, where there is nothing to decide', async () => {
    show(2, { replay: true });
    await wait(endOf(2) + 1000);
    expect(played()).toContain('deal');
    expect(played()).not.toContain('turn');
    expect(tick).not.toHaveBeenCalled();
  });

  it('falls silent and calls the player at once when it is told not to move any more', async () => {
    show(2, { view: HEADS_UP });
    await wait(100);
    expect(hush).not.toHaveBeenCalled();
    show(2, { view: HEADS_UP, pace: null });
    await wait(0);
    expect(running.size).toBe(0);
    expect(hush).toHaveBeenCalledTimes(1);
    expect(tick).toHaveBeenCalledTimes(1);
    expect(played().at(-1)).toBe('turn');
    await wait(3000);
    expect(tick).toHaveBeenCalledTimes(1);
  });

  it('skips what is still moving at a tap beside the seats', async () => {
    const onSeat = vi.fn();
    show(2, { view: HEADS_UP, onSeat });
    await wait(100);
    act(() => app.querySelector<HTMLElement>('button')?.click());
    await wait(0);
    expect(running.size).toBeGreaterThan(0);
    act(() => app.querySelector<HTMLElement>('.f-cloth')?.click());
    await wait(0);
    expect(running.size).toBe(0);
    expect(hush).toHaveBeenCalledTimes(1);
    expect(tick).toHaveBeenCalledTimes(1);
    expect(onSeat).toHaveBeenCalledTimes(1);
  });

  it('draws only those seats again at which something happens', async () => {
    show(4);
    await wait(endOf(4));
    drawn.length = 0;
    show(5); // the call of seat 2, after which seat 3 has to act
    await wait(endOf(5));
    expect(new Set(drawn)).toEqual(new Set(['Bot 2', 'Bot 3']));
  });

  it('leaves no animation behind, whatever happens in a hand', async () => {
    for (let cursor = 2; cursor <= LAST; cursor++) {
      showStrict(cursor);
      await wait(endOf(cursor));
      expect([cursor, running.size]).toEqual([cursor, 0]);
    }
  });

  it('takes the cards of the last hand away the way they lay there', async () => {
    const looks = (within: string) => ['winning', 'dimmed'].map((mark) => app.querySelectorAll(`${within} .c-card[data-${mark}]`).length);
    show(LAST, { pace: null });
    const last = looks('.f-table');
    expect(last).toEqual([5, 4]);
    show(2, { view: { ...view(2), config: { ...HAND.config, id: 'the next hand' } } });
    expect(looks('.f-passing')).toEqual(last);
    await wait(2000);
    expect(app.querySelector('.f-passing')).toBeNull();
  });

  it('puts everything in its place at once when the phone is turned', async () => {
    show(2);
    await wait(100);
    const before = app.querySelector('.f-table')?.getAttribute('data-mode');
    resize(698, 346);
    expect([before, app.querySelector('.f-table')?.getAttribute('data-mode')]).toEqual(['portrait', 'landscape']);
    await wait(0);
    expect(running.size).toBe(0);
    await wait(2000);
    expect(running.size).toBe(0);
  });

  it('only fades when the player wants less motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    const still = pace({ speed: 'normal', motion: 'reduced' });
    for (let cursor = 2; cursor <= LAST; cursor++) {
      show(cursor, { pace: still });
      for (const { frames } of running) for (const frame of frames) expect(frame.transform).toBeUndefined();
      await wait(endOf(cursor, still));
      expect(running.size).toBe(0);
    }
  });

  it('neither moves nor sounds without a pace', async () => {
    for (let cursor = 2; cursor <= LAST; cursor++) {
      show(cursor, { pace: null });
      await wait(0);
      expect(running.size).toBe(0);
    }
    expect(play).not.toHaveBeenCalled();
    expect(tick).not.toHaveBeenCalled();
  });
});
