// @vitest-environment jsdom
import { act, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Amount, Button, Menu, Pill, Popover, Row, Segmented, Sheet, Slider, Stepper, TabBar, toast, ToastHost, Toggle, useKeys, useReadTime, WIDE } from '.';

let root: Root;
let app: HTMLElement;
let isWide: boolean;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  isWide = false;
  // jsdom has no layout, so it has none of these
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: isWide && query === WIDE, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.setPointerCapture = () => {};
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  app = document.createElement('div');
  app.id = 'root';
  document.body.append(app);
  root = createRoot(app);
});

afterEach(() => {
  act(() => root.unmount());
  app.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const show = (ui: ReactNode) => act(() => root.render(ui));
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const press = (key: string, init: KeyboardEventInit = {}) =>
  act(() => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })));
const find = (selector: string): HTMLElement => {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`nothing matches ${selector}`);
  return el;
};
/** A pointer event with the parts that jsdom leaves out. */
const pointer = (type: 'down' | 'move' | 'up' | 'cancel', on: Element, x: number, y = 20, pointerType = 'touch') =>
  act(() => on.dispatchEvent(Object.assign(new MouseEvent(`pointer${type}`, { bubbles: true, clientX: x, clientY: y, buttons: type === 'up' ? 0 : 1 }), { pointerId: 1, pointerType })));
const box = (left: number, top: number, width: number, height: number) => () => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
const byText = (text: string): HTMLElement => {
  const el = [...document.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent?.includes(text));
  if (!el) throw new Error(`no button "${text}"`);
  return el;
};

function Dialog({ onClosed = () => {} }: { readonly onClosed?: () => void }) {
  const [hand, setHand] = useState<string | null>(null);
  return (
    <>
      <Button onClick={() => setHand('Ace king')}>Open</Button>
      <Sheet
        open={hand !== null}
        onClose={() => {
          setHand(null);
          onClosed();
        }}
        title="Review"
      >
        <p>{hand}</p>
      </Sheet>
    </>
  );
}

describe('Sheet', () => {
  it('takes the focus, disables the app and gives both back', () => {
    show(<Dialog />);
    const opener = byText('Open');
    opener.focus();
    act(() => opener.click());
    expect(document.activeElement).toBe(find('[role=dialog]'));
    expect(app.inert).toBe(true);

    press('Escape');
    expect(document.activeElement).toBe(opener);
    expect(app.inert).toBe(false);
    wait(400);
    expect(document.querySelector('[role=dialog]')).toBeNull();
  });

  it.each([
    ['opened', [false]],
    ['closed', [true, false]],
  ])('gives the focus back to nobody when a mouse has %s it, so that Space does not open it again', (_, visible) => {
    show(<Dialog />);
    const opener = byText('Open');
    // jsdom takes every focus for a visible one.
    const answers = [...visible];
    vi.spyOn(opener, 'matches').mockImplementation((selector: string) => selector === ':focus-visible' && (answers.shift() ?? false));
    opener.focus();
    act(() => opener.click());
    act(() => find('[aria-label=Close]').focus());
    act(() => find('[aria-label=Close]').click());
    expect(document.activeElement).toBe(document.body);
  });

  it('keeps its content while it slides away', () => {
    show(<Dialog />);
    act(() => byText('Open').click());
    press('Escape');
    expect(find('[role=dialog]').textContent).toContain('Ace king');
  });

  it('stays until its exit has really ended, however late that began', async () => {
    show(<Dialog />);
    act(() => byText('Open').click());
    let arrive = () => {};
    const exit = { finished: new Promise<void>((resolve) => (arrive = resolve)) } as unknown as Animation;
    find('[role=dialog]').getAnimations = () => [exit];
    press('Escape');
    wait(1000);
    expect(document.querySelector('[role=dialog]')).not.toBeNull();
    await act(async () => arrive());
    expect(document.querySelector('[role=dialog]')).toBeNull();
  });

  it('opened again during a late exit it stays, and still slides away the next time', async () => {
    show(<Dialog />);
    act(() => byText('Open').click());
    let arrive = () => {};
    const exit = { finished: new Promise<void>((resolve) => (arrive = resolve)) } as unknown as Animation;
    find('[role=dialog]').getAnimations = () => [exit];
    press('Escape');
    wait(1000);
    act(() => byText('Open').click());
    await act(async () => arrive());
    expect(find('[role=dialog]').hasAttribute('data-closed')).toBe(false);
    press('Escape');
    expect(find('[role=dialog]').hasAttribute('data-closed')).toBe(true);
  });

  it('closes only the topmost sheet', () => {
    const closed: string[] = [];
    show(
      <>
        <Sheet open onClose={() => closed.push('lower')} title="Lower">
          a
        </Sheet>
        <Sheet open onClose={() => closed.push('upper')} title="Upper">
          b
        </Sheet>
      </>,
    );
    press('Escape');
    expect(closed).toEqual(['upper']);
    expect([...document.querySelectorAll<HTMLElement>('[role=dialog]')].map((el) => el.inert)).toEqual([true, false]);
  });
});

describe('Button', () => {
  it('keeps "Raise $1,250" in the middle after the "to" had to leave', () => {
    const ui = (amount: string) => (
      <Button variant="raise" amount={amount}>
        Raise to
      </Button>
    );
    show(ui('$1,250'));
    const label = find('.k-btn-label');
    expect(label.textContent).toBe('Raise to $1,250'); // screen readers get all of it
    label.getBoundingClientRect = box(10, 10, 100, 22);
    Object.defineProperty(label, 'offsetWidth', { value: 100 });
    find('.k-btn-label .num').getBoundingClientRect = box(60, 10, 50, 22);
    let lines = [box(26, 10, 30, 22)(), box(40, 32, 16, 22)()]; // "Raise" stands 16px in, "to" is on the hidden line below
    Range.prototype.getClientRects = () => lines as unknown as DOMRectList;
    show(ui('$1,260'));
    expect(label.style.translate).toBe('-8px');

    lines = [box(30, 32, 26, 22)()]; // no word is left: the amount alone
    show(ui('$12,480'));
    expect(label.style.translate).toBe('-25px');

    lines = [box(10, 10, 46, 22)()]; // everything fits
    show(ui('9.8'));
    expect(label.style.translate).toBe('');
    Reflect.deleteProperty(Range.prototype, 'getClientRects');
  });

  it('stays focusable while loading, and ignores presses', () => {
    const onClick = vi.fn();
    show(<Button onClick={onClick}>Deal</Button>);
    byText('Deal').focus();
    show(<Button onClick={onClick} loading>Deal</Button>);
    act(() => byText('Deal').click());
    expect(onClick).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(byText('Deal'));
    show(<Button onClick={onClick}>Deal</Button>);
    act(() => byText('Deal').click());
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('follows its link or sends its form only when it is not loading', () => {
    const isStopped = (el: HTMLElement) => {
      const e = new MouseEvent('click', { bubbles: true, cancelable: true });
      act(() => el.dispatchEvent(e));
      return e.defaultPrevented;
    };
    show(<Button href="#hands">Hands</Button>);
    expect(isStopped(find('a'))).toBe(false);
    show(<Button href="#hands" loading>Hands</Button>);
    expect(isStopped(find('a'))).toBe(true);
    show(<Button type="submit" loading>Save</Button>);
    expect(isStopped(find('button'))).toBe(true);
  });
});

describe('Row', () => {
  it('is a link that goes nowhere when it is disabled', () => {
    show(<Row title="Hand 1" href="#hands/1" />);
    expect(find('a').getAttribute('href')).toBe('#hands/1');
    show(<Row title="Hand 1" href="#hands/1" disabled />);
    expect(find('a').hasAttribute('href')).toBe(false);
    expect(find('[role=link]').getAttribute('aria-disabled')).toBe('true');
  });

  it('is a button when it opens a menu or more of itself', () => {
    show(<Menu label="Stakes" trigger={<Row title="Stakes" value="$1/$2" chevron="menu" />} items={[{ label: '$2/$4', onSelect: () => {} }]} />);
    expect(byText('Stakes').getAttribute('aria-haspopup')).toBe('menu');
    expect(byText('Stakes').getAttribute('popovertarget')).toBe(find('[role=menu]').id);

    const onClick = vi.fn();
    show(<Row title="Back up" chevron="fold" aria-expanded={false} onClick={onClick} />);
    act(() => byText('Back up').click());
    expect(onClick).toHaveBeenCalledOnce();
    expect(byText('Back up').getAttribute('aria-expanded')).toBe('false');

    show(<Row title="Players" value={6} />);
    expect(document.querySelector('button')).toBeNull();
  });
});

describe('useReadTime', () => {
  it('takes no answer to a question that has only just appeared', () => {
    let isRead = () => true;
    const Question = () => {
      isRead = useReadTime();
      return null;
    };
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    show(<Question />);
    now.mockReturnValue(1300);
    expect(isRead()).toBe(false);
    now.mockReturnValue(1600);
    expect(isRead()).toBe(true);
    now.mockRestore();
  });
});

describe('useKeys', () => {
  const heard: string[] = [];
  function Screen({ enabled = true }: { readonly enabled?: boolean }) {
    const part = useRef<HTMLParagraphElement>(null);
    useKeys(({ key }) => key !== 'x' && heard.push(`screen ${key}`) > 0, { enabled });
    useKeys(({ key }) => key === 'ArrowRight' && heard.push('part') > 0, { enabled, within: part });
    return (
      <>
        <Button>Deal</Button>
        <input aria-label="Name" />
        <p ref={part}>Decision 1</p>
      </>
    );
  }
  /** Who has a use for the key. */
  const hear = (key: string) => {
    heard.length = 0;
    const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    act(() => (document.activeElement ?? document.body).dispatchEvent(e));
    return e.defaultPrevented ? [...heard] : [...heard, 'browser'];
  };

  it('hears keys wherever the focus is, and leaves those that mean nothing to the browser', () => {
    show(<Screen />);
    expect(hear('f')).toEqual(['screen f']);
    expect(hear('x')).toEqual(['browser']);
    byText('Deal').focus();
    expect(hear('f')).toEqual(['screen f']);
    show(<Screen enabled={false} />);
    expect(hear('f')).toEqual(['browser']);
  });

  it('leaves the keys to a text field and to the button that Tab has reached', () => {
    show(<Screen />);
    find('input').focus();
    expect(hear('f')).toEqual(['browser']);
    const button = byText('Deal');
    button.focus();
    Object.assign(button, { matches: (selector: string) => selector.includes(':focus-visible') }); // jsdom does not tell how the focus came
    expect(hear(' ')).toEqual(['browser']);
    expect(hear('f')).toEqual(['screen f']);
  });

  it('is silent under a sheet, but not in it', () => {
    show(<Screen />);
    app.inert = true;
    expect(hear('f')).toEqual(['browser']);
    expect(hear('ArrowRight')).toEqual(['part']);
    app.setAttribute('inert', ''); // jsdom keeps the two apart
    expect(hear('ArrowRight')).toEqual(['browser']);
  });
});

describe('Pill', () => {
  it('is a button exactly when it does something', () => {
    show(<Pill>BTN</Pill>);
    expect(document.querySelector('button')).toBeNull();
    show(<Pill onClick={() => {}} selected>All</Pill>);
    expect(byText('All').getAttribute('aria-pressed')).toBe('true');
    show(<Pill popoverTarget="menu">More</Pill>);
    expect(byText('More').tagName).toBe('BUTTON');
  });
});

describe('Segmented', () => {
  function Streets() {
    const [street, setStreet] = useState('flop');
    return <Segmented label="Street" value={street} onChange={setStreet} options={['flop', 'turn', 'river'].map((value) => ({ value, label: value }))} />;
  }

  it('moves with the arrow keys, around the ends, and takes the focus along', () => {
    show(<Streets />);
    const chosen = () => find('[aria-checked=true]');
    chosen().focus();
    for (const [key, street] of [['ArrowRight', 'turn'], ['End', 'river'], ['ArrowRight', 'flop'], ['ArrowLeft', 'river'], ['Home', 'flop']]) {
      press(key);
      expect(chosen().textContent).toBe(street);
      expect(document.activeElement).toBe(chosen());
    }
    expect(document.querySelectorAll('[role=radio][tabindex="0"]')).toHaveLength(1);
  });

  it('passes over what cannot be chosen now', () => {
    const chosen: string[] = [];
    function BuyIn() {
      const [depth, setDepth] = useState('');
      const options = ['50', '100', '200', '300'].map((value) => ({ value, label: value, disabled: value === '50' || value === '200' }));
      return (
        <Segmented
          label="Buy-in"
          value={depth}
          options={options}
          onChange={(next) => {
            chosen.push(next);
            setDepth(next);
          }}
        />
      );
    }
    show(<BuyIn />);
    expect(find('[tabindex="0"]').textContent).toBe('100'); // nothing is chosen yet
    act(() => byText('200').click());
    act(() => byText('100').click());
    byText('100').focus();
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'Home', 'End']) press(key);
    const control = find('[role=radiogroup]');
    control.getBoundingClientRect = box(0, 0, 400, 44);
    pointer('down', control, 350);
    pointer('move', control, 250);
    pointer('move', control, 150);
    pointer('up', control, 50);
    expect(chosen).toEqual(['100', '300', '100', '300', '100', '300', '100']); // the last one with the finger
  });

  it('chooses on release, unless the finger has left the control', () => {
    show(<Streets />);
    const control = find('[role=radiogroup]');
    control.getBoundingClientRect = box(0, 0, 300, 44);
    pointer('down', control, 150);
    pointer('up', control, 150, 300);
    expect(find('[aria-checked=true]').textContent).toBe('flop');
    pointer('down', control, 150);
    pointer('up', control, 160, 60);
    expect(find('[aria-checked=true]').textContent).toBe('turn');
  });

  it('slides with the finger, wherever it goes', () => {
    show(<Streets />);
    const control = find('[role=radiogroup]');
    control.getBoundingClientRect = box(0, 0, 300, 44);
    pointer('down', control, 50);
    pointer('move', control, 150, 90);
    expect(find('[aria-checked=true]').textContent).toBe('turn');
    pointer('move', control, 280, 200);
    pointer('up', control, 280, 200);
    expect(find('[aria-checked=true]').textContent).toBe('river');
  });
});

describe('Slider', () => {
  let commits: number[];
  beforeEach(() => {
    commits = [];
  });
  function Bet() {
    const [value, setValue] = useState(0.5);
    return <Slider label="Bet" value={value} onChange={setValue} onCommit={(v) => commits.push(Number(v.toFixed(2)))} ticks={[0.33, 0.75]} step={0.01} />;
  }
  /** 338px wide: the middle of the thumb travels from 19 to 319, so the value 0.5 is at 169. */
  const showBet = () => {
    show(<Bet />);
    const slider = find('[role=slider]');
    slider.getBoundingClientRect = box(0, 0, 338, 44);
    return slider;
  };
  const valueOf = (slider: HTMLElement) => Number(slider.getAttribute('aria-valuenow'));

  it('answers to the keyboard and reports every settled value', () => {
    const slider = showBet();
    slider.focus();
    press('ArrowRight');
    press('ArrowRight', { shiftKey: true });
    press('PageUp');
    press('PageDown');
    press('End');
    press('Home');
    expect(commits).toEqual([0.51, 0.56, 0.75, 0.33, 1, 0]);
    expect(valueOf(slider)).toBe(0);
  });

  it('does not change when a finger on the track scrolls the page', () => {
    const slider = showBet();
    pointer('down', slider, 49);
    pointer('move', slider, 50, 12);
    expect(valueOf(slider)).toBe(50); // could still be a tap, a slide or a scroll
    pointer('cancel', slider, 50, 12); // the browser takes over
    expect(valueOf(slider)).toBe(50);
    expect(commits).toEqual([]);
  });

  it('goes to where the track was tapped, or follows the finger from there', () => {
    const slider = showBet();
    pointer('down', slider, 49);
    pointer('up', slider, 49);
    expect(commits).toEqual([0.1]);
    pointer('down', slider, 259);
    pointer('move', slider, 289);
    expect(valueOf(slider)).toBe(90);
    pointer('up', slider, 289);
    expect(commits).toEqual([0.1, 0.9]);
  });

  it('jumps at once for a mouse, which does not scroll by dragging', () => {
    const slider = showBet();
    pointer('down', slider, 49, 20, 'mouse');
    expect(valueOf(slider)).toBe(10);
  });

  it('goes back when a drag turns into something else', () => {
    const slider = showBet();
    pointer('down', slider, 175); // beside the middle of the thumb: grabbing does not move it
    expect(valueOf(slider)).toBe(50);
    pointer('move', slider, 235);
    expect(valueOf(slider)).toBe(70);
    pointer('cancel', slider, 235);
    expect(valueOf(slider)).toBe(50);
    expect(commits).toEqual([]);
  });
});

describe('Stepper', () => {
  let seen: number[];
  function Players({ start }: { readonly start: number }) {
    const [n, setN] = useState(start);
    return (
      <Stepper
        label="Players"
        min={2}
        max={8}
        value={n}
        onChange={(v) => {
          seen.push(v);
          setN(v);
        }}
      />
    );
  }
  beforeEach(() => {
    seen = [];
  });

  it('stops at its limits and keeps the focus there', () => {
    show(<Players start={7} />);
    const more = find('[aria-label=More]');
    more.focus();
    act(() => more.click());
    expect(more.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(more);
    act(() => more.click());
    expect(seen).toEqual([8]);
    expect(find('output').textContent).toBe('8');
  });

  it('repeats while it is held, and hears the next press after that', () => {
    show(<Players start={5} />);
    const [less, more] = [find('[aria-label=Less]'), find('[aria-label=More]')];
    const click = (el: Element, detail: number) => act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail })));
    pointer('down', less, 10);
    for (let i = 0; i < 50; i++) wait(40);
    pointer('up', less, 10);
    click(less, 1); // ends the long press, so it is no step of its own
    expect(seen).toEqual([4, 3, 2]);
    pointer('down', more, 10);
    wait(430);
    pointer('up', more, 10); // slid off the button, so no click follows
    click(more, 0); // by keyboard
    expect(seen).toEqual([4, 3, 2, 3, 4]);
  });
});

describe('Toggle', () => {
  it('is a real switch', () => {
    const onChange = vi.fn();
    show(<Toggle label="Sound" checked={false} onChange={onChange} />);
    const input = find('[role=switch]') as HTMLInputElement;
    expect(input.getAttribute('aria-label')).toBe('Sound');
    act(() => input.click());
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('Amount', () => {
  it('counts from the old to the new value and ends exactly there', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const start = performance.now();
    show(<Amount value={1000} />);
    show(<Amount value={2000} />);
    expect(app.textContent).toBe('$10');
    act(() => frames.shift()?.(start + 200));
    const midway = Number(app.textContent?.replace(/[^0-9.]/g, ''));
    expect(midway).toBeGreaterThan(10);
    expect(midway).toBeLessThan(20);
    act(() => frames.shift()?.(start + 5000));
    expect(app.textContent).toBe('$20');
  });

  it.each([
    ['big blinds down to nothing', 500, 0, { units: 'bb', bb: 200 } as const, /^\d(\.\d)?$/],
    ['whole dollars without cents', 610_00, 10_000_00, undefined, /^\$[\d,]+$/],
    ['cents where there are any', 12_50, 20_00, undefined, /^\$\d+(\.\d\d)?$/],
  ])('writes nothing on the way that the ends would not: %s', (_, from, to, units, look) => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    show(<Amount value={from} units={units} />);
    show(<Amount value={to} units={units} />);
    const texts = new Set<string | null>();
    for (let t = 0; t < 440; t += 16) {
      act(() => vi.advanceTimersByTime(16));
      texts.add(app.textContent);
    }
    expect(texts.size).toBeGreaterThan(5);
    for (const text of texts) expect(text).toMatch(look);
  });

  it('jumps when motion is reduced', () => {
    document.documentElement.dataset.motion = 'reduced';
    show(<Amount value={1000} />);
    show(<Amount value={2000} />);
    expect(app.textContent).toBe('$20');
    delete document.documentElement.dataset.motion;
  });
});

describe('toast', () => {
  it('shows one message at a time and takes it away again', () => {
    show(<ToastHost />);
    const region = find('[role=status]');
    act(() => toast('Hand saved'));
    act(() => toast('Hand deleted', { action: { label: 'Undo', onPress: () => {} } }));
    expect(region.textContent).toBe('Hand deletedUndo');
    wait(4900);
    expect(find('.k-toast').hasAttribute('data-closed')).toBe(false);
    wait(200);
    expect(find('.k-toast').hasAttribute('data-closed')).toBe(true); // on its way out
    wait(400);
    expect(region.textContent).toBe('');
  });
});

describe('Popover', () => {
  /** jsdom has no popovers. This is what a browser does. */
  let shown: HTMLElement | null;
  const toggle = (panel: HTMLElement, newState: 'open' | 'closed') => {
    shown = newState === 'open' ? panel : null;
    panel.style.display = newState === 'open' ? 'block' : 'none';
    for (const type of ['beforetoggle', 'toggle']) act(() => panel.dispatchEvent(Object.assign(new Event(type), { newState })));
  };
  beforeEach(() => {
    shown = null;
    const real = document.querySelector.bind(document);
    vi.spyOn(document, 'querySelector').mockImplementation((selector: string) => (selector.includes(':popover-open') ? shown : real(selector)));
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  /** A finger on an element. A press beside an open popover has closed it when the click arrives. */
  const tap = (el: Element) => {
    act(() => el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })));
    if (shown && !el.closest('[popover], [popovertarget]')) toggle(shown, 'closed');
    act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
  };
  const open = (role: 'dialog' | 'menu') => {
    const panel = find(`[role=${role}]`);
    panel.hidePopover = () => toggle(panel, 'closed');
    toggle(panel, 'open');
    return find('[aria-haspopup]');
  };
  const isOpen = () => find('[aria-haspopup]').getAttribute('aria-expanded') === 'true';
  const scroll = (el: Element) => act(() => el.dispatchEvent(new Event('scroll')));

  const Definition = () => (
    <>
      <Popover label="Pot odds" trigger={<Button>pot odds</Button>}>
        <a href="#more">More</a>
      </Popover>
      <Button>Next</Button>
    </>
  );

  it('takes the focus, and closes when the focus moves on', () => {
    show(<Definition />);
    open('dialog');
    expect(document.activeElement).toBe(find('[role=dialog]'));
    act(() => find('[role=dialog] a').focus());
    expect(isOpen()).toBe(true);
    act(() => byText('Next').focus());
    expect(isOpen()).toBe(false);
  });

  it('closes when the page scrolls its trigger away, but not when something else scrolls', () => {
    show(<Definition />);
    const trigger = open('dialog');
    scroll(find('[role=dialog]'));
    expect(isOpen()).toBe(true);
    trigger.getBoundingClientRect = box(0, -40, 80, 44);
    scroll(app);
    expect(isOpen()).toBe(false);
  });

  it('closes on a press beside it, which does nothing else', () => {
    const fold = vi.fn();
    const heard = vi.fn();
    const page = (
      <div onPointerDown={heard}>
        <Button onClick={fold}>Fold</Button>
      </div>
    );
    show(
      <>
        <Definition />
        {page}
      </>,
    );
    open('dialog');
    tap(byText('Fold'));
    expect(isOpen()).toBe(false);
    expect([heard.mock.calls.length, fold.mock.calls.length]).toEqual([0, 0]);
    act(() => byText('Fold').click()); // Enter on the button: no finger, so not the click that belongs to that press
    tap(byText('Fold'));
    expect([heard.mock.calls.length, fold.mock.calls.length]).toEqual([1, 2]);

    // Without a popover on the page nobody listens any more.
    open('dialog');
    const left = shown;
    show(page);
    shown = left;
    tap(byText('Fold'));
    expect(fold).toHaveBeenCalledTimes(3);
  });

  it('hears a press on itself and on its own button', () => {
    const pressed = vi.fn();
    show(
      <Popover label="Speed" trigger={<Button onClick={() => pressed('trigger')}>Speed</Button>}>
        <button type="button" onClick={() => pressed('inside')}>
          Fast
        </button>
      </Popover>,
    );
    open('dialog');
    tap(byText('Fast'));
    tap(byText('Speed'));
    expect(pressed.mock.calls.flat()).toEqual(['inside', 'trigger']);
  });

  it('as a menu starts at the first choice and moves with the arrow keys', () => {
    const chosen = vi.fn();
    show(
      <Menu
        label="Hand"
        trigger={<Button>Menu</Button>}
        items={[{ label: 'Share', disabled: true, onSelect: () => {} }, { label: 'Retry', onSelect: chosen }, 'divider', { label: 'Delete', onSelect: () => {} }]}
      />,
    );
    open('menu');
    const at = () => document.activeElement?.textContent;
    expect(at()).toBe('Retry');
    press('ArrowDown');
    expect(at()).toBe('Delete');
    press('ArrowDown');
    expect(at()).toBe('Retry');
    act(() => (document.activeElement as HTMLElement).click());
    expect(chosen).toHaveBeenCalledOnce();
    expect(isOpen()).toBe(false);
  });
});

describe('TabBar', () => {
  const tabs = ['play', 'hands'].map((key) => ({ key, label: key, href: `#${key}`, icon: null, activeIcon: null }));
  let scroller: HTMLElement;

  beforeEach(() => {
    show(
      <>
        <div data-scroller="" />
        <TabBar items={tabs} current="play" />
      </>,
    );
    scroller = find('[data-scroller]');
    Object.defineProperties(scroller, { scrollHeight: { value: 3000 }, clientHeight: { value: 600 } });
    location.hash = '#play';
  });
  const scrollTo = (y: number) => {
    scroller.scrollTop = y;
    scroller.dispatchEvent(new Event('scroll'));
  };
  const isMinimised = () => find('.k-tabbar').hasAttribute('data-min');
  const goesThrough = (label: string) => {
    const e = new MouseEvent('click', { bubbles: true, cancelable: true });
    act(() => find(`.k-tab[href="#${label}"]`).dispatchEvent(e));
    return !e.defaultPrevented;
  };

  it('on a phone shrinks while scrolling down, and the first tap only opens it', () => {
    [0, 20, 60, 100].forEach(scrollTo);
    expect(isMinimised()).toBe(true);
    expect(goesThrough('hands')).toBe(false);
    expect(isMinimised()).toBe(false);
    expect(goesThrough('hands')).toBe(true);
  });

  it('on a wide screen every click counts', () => {
    isWide = true;
    [0, 20, 60, 100].forEach(scrollTo);
    expect(goesThrough('hands')).toBe(true);
  });

  it('is complete again on every new screen', () => {
    [0, 20, 60, 100].forEach(scrollTo);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(isMinimised()).toBe(false);
  });

  it('goes to the top of the screen it is on, and nowhere else', () => {
    const goals: unknown[] = [];
    scroller.scrollTo = (goal?: unknown) => goals.push(goal);
    expect(goesThrough('hands')).toBe(true);
    expect(goals).toEqual([]);
    for (const hash of ['#play', '', '#play?filter=mistakes']) {
      history.replaceState(null, '', hash || location.pathname);
      expect(goesThrough('play')).toBe(false);
    }
    expect(goals).toEqual(Array(3).fill({ top: 0, behavior: 'smooth' }));
  });

  it('leads out of a page inside the tab', () => {
    scroller.scrollTo = () => expect.unreachable();
    history.replaceState(null, '', '#play/42');
    expect(goesThrough('play')).toBe(true);
  });
});
