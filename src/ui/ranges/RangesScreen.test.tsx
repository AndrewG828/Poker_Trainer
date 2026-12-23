// @vitest-environment jsdom
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memory, NEW_MEMORY } from './memory';
import RangesScreen from './RangesScreen';

vi.mock('@/game/app', async () => ({ brain: (await import('@/brain/mock')).createMockBrain({ delay: 0 }) }));

let app: HTMLElement;
let root: Root;

beforeEach(() => {
  // jsdom has no layout, no media queries and no animations.
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  Element.prototype.scrollTo = () => {};
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.animate = () => ({ cancel: () => {}, finished: Promise.resolve() }) as unknown as Animation;
  memory.set(NEW_MEMORY);
  app = document.createElement('div');
  app.id = 'root';
  document.body.append(app);
});

afterEach(() => {
  root.unmount();
  app.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function open(hash: string) {
  history.replaceState(null, '', hash);
  root = createRoot(app);
  root.render(<RangesScreen />);
}

/** The first charts of the imitation take their time. */
const waitFor = (check: () => void) => vi.waitFor(check, { timeout: 20_000, interval: 20 });
const said = () => (app.querySelector('h2')?.textContent ?? '').replaceAll('\u2060', '').replaceAll('\u00a0', ' ');
const says = (text: string) => waitFor(() => expect(said()).toContain(text));
/** The first button whose name starts like this. */
const button = (name: string): HTMLElement => {
  const found = [...app.querySelectorAll<HTMLElement>('button')].find((el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').startsWith(name));
  if (!found) throw new Error(`No button "${name}"`);
  return found;
};
/** A tap with the time browsers give it. jsdom takes another clock. */
const tap = (el: HTMLElement) =>
  el.dispatchEvent(Object.defineProperty(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }), 'timeStamp', { value: performance.now() }));
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const line = () => new URLSearchParams(location.hash.split('?')[1]).get('line');
const view = (name: string) => [...app.querySelectorAll<HTMLElement>('.r-views button')].find((el) => el.textContent === name)?.click();

describe('the charts', () => {
  it('show what the address says, and write there what is chosen', async () => {
    open('#ranges?players=6&depth=100&line=ff');
    await says('Everyone before you folded, you are in the cutoff');
    button('Raise 2.5').click();
    await says('Cutoff raised to 2.5, you are on the button');
    expect(line()).toBe('ffr');
    history.back();
    await says('you are in the cutoff');
    expect(line()).toBe('ff');
  });

  it('go back in the hand to change what somebody did', async () => {
    open('#ranges?players=6&depth=100&line=ffrf');
    await says('you are in the small blind');
    button('Cutoff: Raise 2.5').click();
    await says('Everyone before you folded, you are in the cutoff');
  });

  it('answer the common questions from where they are', async () => {
    open('#ranges?players=6&depth=100&line=fff');
    await says('you are on the button');
    button('Against a re-raise').click();
    await says('re-raised');
    expect(said()).toContain('you are on the button');
    button('Against a raise').click();
    await says('raised to 2.5, you are on the button');
  });

  it('end where the last of several quick taps leads', async () => {
    open('#ranges?players=7&depth=50&line=ffffr');
    await says('you are in the small blind');
    // Many charts have to be read on the way to a re-raise, but hardly any to the first player in.
    button('Against a re-raise').click();
    button('Who opens what').click();
    await pause(600);
    expect(said()).toBe('Everyone before you folded, you are in the small blind');
    button('Against a re-raise').click();
    button('Raise').click();
    await pause(600);
    expect(said()).toContain('Small blind raised to');
  });

  it('bring nobody back who has left them', async () => {
    open('#ranges?players=5&depth=50&line=ffr');
    await says('you are in the small blind');
    button('Against a re-raise').click();
    view('Drill');
    await pause(600);
    expect(location.hash).toBe('#ranges?view=drill');
    root.unmount();

    // The chosen hand is written to the address a little later. Until the next screen has loaded, this one is still there.
    open('#ranges?players=5&depth=50&line=ffr&hand=AKs');
    await says('you are in the small blind');
    button('Show all hands').click();
    location.hash = '#play';
    await pause(600);
    expect(location.hash).toBe('#play');
  });

  it('go on from where a link stops making sense', async () => {
    open('#ranges?players=6&depth=100&line=ffcrrrr');
    await says('Everyone before you folded, you are in the cutoff');
    await waitFor(() => expect(line()).toBe('ff'));
  });

  it('remember where they were', async () => {
    open('#ranges?players=3&depth=50&line=r');
    await says('Button raised to 2.5, you are in the small blind');
    root.unmount();
    open('#ranges');
    await says('Button raised to 2.5, you are in the small blind');
    expect(line()).toBe('r');
  });
});

describe('the drill', () => {
  const press = (key: string, init: KeyboardEventInit = {}) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key, code: key === ' ' ? 'Space' : `Digit${key}`, bubbles: true, cancelable: true, ...init }));
  const isAsking = () => waitFor(() => expect(app.querySelector('.r-question')).not.toBeNull());
  const isJudging = () => waitFor(() => expect(app.querySelector('.r-verdict')).not.toBeNull());
  const count = () => memory.get().drill.count;
  /** Opens it with a question. It goes on where the test before has left it, maybe with an answer. */
  const openDrill = async () => {
    open('#ranges?view=drill');
    await waitFor(() => {
      if (app.querySelector('.r-verdict')) press(' ');
      expect(app.querySelector('.r-question')).not.toBeNull();
    });
    // The keys work a moment after the first picture.
    await pause(20);
  };

  it('is played with the keyboard', async () => {
    await openDrill();
    press('1', { repeat: true });
    press('5');
    press(' ');
    expect(count()).toBe(0);
    press('1');
    await isJudging();
    // The answer stands.
    press('2');
    expect(count()).toBe(1);
    press(' ');
    await isAsking();
    press('2');
    await isJudging();
    expect(count()).toBe(2);
  });

  it('ignores a tap that was meant for the button before', async () => {
    await openDrill();
    await pause(320);
    tap(app.querySelector<HTMLElement>('.r-dock button') as HTMLElement);
    await isJudging();
    tap(button('Next'));
    await pause(60);
    expect(app.querySelector('.r-verdict')).not.toBeNull();
    await pause(300);
    tap(button('Next'));
    await isAsking();
    expect(count()).toBe(1);
  });

  it('gets the keys back after a click, wherever the focus was', async () => {
    await openDrill();
    await pause(320);
    // That is where Escape leaves it when it closes the menu.
    app.querySelector<HTMLElement>('.r-setup')?.focus();
    const answer = app.querySelector<HTMLElement>('.r-dock button') as HTMLElement;
    for (const type of ['mousedown', 'click']) answer.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, detail: 1 }));
    await isJudging();
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
    await isAsking();
  });

  it('keeps the question while somebody looks at the charts', async () => {
    await openDrill();
    const question = app.querySelector('.r-question')?.textContent;
    view('Charts');
    await waitFor(() => expect(app.querySelector('.r-charts')).not.toBeNull());
    view('Drill');
    await isAsking();
    expect(app.querySelector('.r-question')?.textContent).toBe(question);
  });
});
