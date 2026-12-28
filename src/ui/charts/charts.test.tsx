// @vitest-environment jsdom
import { act, useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { classCells, classFromName } from '@/poker/cards';
import { Sheet } from '@/ui/kit';
import { BarList, DecisionSummary, LineChart, PriceBar, RangeGrid, Sparkline, StrategyBar } from '.';

const WIDTH = 358;
/** Where the top of every element lies in the window, and how tall the read-out is. jsdom has no layout. */
let gridTop: number;
let root: Root;
let app: HTMLElement;
const scrolledTo: Element[] = [];

const define = (name: 'clientWidth' | 'offsetHeight', get: (this: HTMLElement) => number) => Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get });

beforeEach(() => {
  gridTop = 300;
  scrolledTo.length = 0;
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const top = this.closest('.ch-range') ? gridTop : 0;
    return { left: 0, right: WIDTH, width: WIDTH, top, bottom: top + WIDTH, height: WIDTH, x: 0, y: top } as DOMRect;
  });
  Element.prototype.scrollIntoView = function () {
    scrolledTo.push(this);
  };
  define('clientWidth', () => WIDTH);
  define('offsetHeight', () => 100);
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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
  Reflect.deleteProperty(HTMLElement.prototype, 'offsetHeight');
});

const show = (ui: ReactNode) => act(() => root.render(ui));
const find = (selector: string): HTMLElement => {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`nothing matches ${selector}`);
  return el;
};
const text = (selector: string): string | null => document.querySelector(selector)?.textContent ?? null;
const press = (key: string) => act(() => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));

const all = (value: number): number[] => classCells.map(() => value);
const range = {
  label: 'Test range',
  actions: [
    { label: 'Raise', color: '#FF8C42' },
    { label: 'Fold', color: '#3D6EE6', quiet: true },
  ],
  reach: classCells.map(({ name }) => (name === 'KK' ? 0.4 : 1)),
  freq: [all(0.25), all(0.75)],
};

describe('RangeGrid with the keyboard', () => {
  const read = () => text('.ch-loupe strong');

  it('reads out hand after hand, even when the screen keeps no selection', () => {
    show(<RangeGrid {...range} />);
    act(() => find('.ch-range').focus());
    press('ArrowRight');
    expect(read()).toBe('AA'); // the first key shows where it starts
    press('ArrowRight');
    expect(read()).toBe('AKs');
    press('ArrowDown');
    expect(read()).toBe('KK');
    expect(text('[role=status]')).toBe('KK, 40% in range: Raise 25%, Fold 75%');
    press('End');
    expect(read()).toBe('K2s');
    expect(scrolledTo[scrolledTo.length - 1]).toBe(find('.ch-range-pick'));
  });

  it('starts at the own hand and tells the screen what is chosen', () => {
    const chosen: string[] = [];
    function Screen() {
      const [cell, setCell] = useState<number | null>(null);
      return (
        <RangeGrid
          {...range}
          hero={classFromName('T9s')}
          selected={cell}
          onSelect={(next) => {
            chosen.push(classCells[next].name);
            setCell(next);
          }}
        />
      );
    }
    show(<Screen />);
    act(() => find('.ch-range').focus());
    for (const key of ['ArrowUp', 'ArrowUp', 'ArrowLeft', 'Tab']) press(key);
    expect(chosen).toEqual(['T9s', 'J9s', 'JTs']);
  });

  it('puts the read-out away on Escape and when the focus leaves', () => {
    show(
      <>
        <RangeGrid {...range} />
        <button type="button">Next</button>
      </>,
    );
    const grid = find('.ch-range');
    act(() => grid.focus());
    press('ArrowRight');
    press('Escape');
    expect(read()).toBeNull();
    press('ArrowRight');
    act(() => find('button').focus());
    expect(read()).toBeNull();
  });
});

describe('RangeGrid with a screen reader', () => {
  const cells = () => [...document.querySelectorAll<HTMLElement>('[role="table"] > [role="row"] > [role="cell"]')];
  const label = () => find('.ch-range').getAttribute('aria-label');

  it('has every hand as text at the place where it is drawn', () => {
    show(<RangeGrid {...range} />);
    expect(document.querySelectorAll('[role="row"]')).toHaveLength(13);
    expect(cells().map(({ textContent }) => textContent?.split(/[:,]/)[0])).toEqual(classCells.map(({ name }) => name));
    expect(cells()[classFromName('KK')].textContent).toBe('KK, 40% in range: Raise 25%, Fold 75%');
    expect(cells()[classFromName('72o')].textContent).toBe('72o: Raise 25%, Fold 75%');
  });

  it('chooses the hand it stands on when that is activated', () => {
    const onSelect = vi.fn();
    show(<RangeGrid {...range} selected={null} onSelect={onSelect} />);
    act(() => cells()[classFromName('T9s')].click());
    expect(onSelect.mock.calls).toEqual([[classFromName('T9s')]]);
  });

  it('speaks of arrow keys only where there is a keyboard', () => {
    show(<RangeGrid {...range} />);
    expect(label()).toBe('Test range');
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    show(<RangeGrid {...range} label="With a mouse" />);
    expect(label()).toBe('With a mouse. Use the arrow keys to read it.');
  });
});

describe('RangeGrid with a finger', () => {
  const touch = (type: 'touchstart' | 'touchmove' | 'touchend', name?: string) => {
    const { row, col } = classCells[classFromName(name ?? 'AA')];
    const at = { clientX: ((col + 0.5) * WIDTH) / 13, clientY: gridTop + ((row + 0.5) * WIDTH) / 13 };
    return act(() => find('.ch-range').dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { touches: name ? [at] : [] })));
  };
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  const read = () => text('.ch-loupe strong');

  it('shows a tapped hand for a moment', () => {
    show(<RangeGrid {...range} />);
    touch('touchstart', 'T9s');
    touch('touchend');
    expect(read()).toBe('T9s');
    wait(2500);
    expect(read()).toBeNull();
  });

  it('puts the read-out of a tap away as soon as the next touch scrolls', () => {
    show(<RangeGrid {...range} />);
    touch('touchstart', 'T9s');
    touch('touchend');
    touch('touchstart', 'T9s');
    touch('touchmove', '87o');
    expect(read()).toBeNull();
  });

  it('hands a tap over to a screen that keeps a selection', () => {
    const onSelect = vi.fn();
    show(<RangeGrid {...range} selected={null} onSelect={onSelect} />);
    touch('touchstart', 'T9s');
    touch('touchend');
    expect(onSelect.mock.calls).toEqual([[classFromName('T9s')]]);
    expect(read()).toBeNull();
  });

  it('reads beside the finger where there is no room above it', () => {
    show(
      <div style={{ overflowY: 'auto' }}>
        <RangeGrid {...range} />
      </div>,
    );
    const side = (name: string) => {
      touch('touchstart', name);
      wait(200);
      const at = find('.ch-loupe').dataset.side;
      touch('touchend');
      return at;
    };
    expect(side('AKs')).toBeUndefined();
    gridTop = 60;
    expect(side('AKs')).toBe('right');
    expect(side('A3s')).toBe('left');
    expect(side('72o')).toBeUndefined();
  });
});

describe('Escape in a chart inside a sheet', () => {
  it('only puts the read-out away, the next one closes the sheet', () => {
    const onClose = vi.fn();
    show(
      <Sheet open onClose={onClose} title="Review">
        <RangeGrid {...range} />
        <LineChart label="Won" series={[{ label: 'Won', color: '#FFF', values: [1, 2, 3] }]} />
      </Sheet>,
    );
    for (const chart of ['.ch-range', '.ch-line-plot']) {
      onClose.mockClear();
      act(() => find(chart).focus());
      press('ArrowLeft');
      press('Escape');
      expect(onClose).not.toHaveBeenCalled();
      press('Escape');
      expect(onClose).toHaveBeenCalledOnce();
    }
  });
});

describe('LineChart', () => {
  const chart = (values: readonly number[], zero = true) => <LineChart label="Won" height={120} zero={zero} series={[{ label: 'Won', color: '#FFF', values, area: true }]} />;
  const ticks = () => [...document.querySelectorAll('.ch-tick')].map((el) => el.textContent);

  it('draws nothing, and does not fail, without a line to draw', () => {
    for (const zero of [true, false]) {
      show(chart([], zero));
      expect(document.querySelector('.ch-line')).toBeNull();
    }
  });

  it('leaves out values that are no numbers', () => {
    show(chart([1, NaN, 3, Infinity]));
    expect(find('.ch-line').innerHTML).not.toMatch(/NaN|Infinity/);
    expect(text('.ch-line-head b')).toBe('–');
  });

  it('writes numbers with a real minus, separators and the decimals they need', () => {
    show(chart([0, -20, -80]));
    expect(text('.ch-line-head b')).toBe('\u221280');
    show(chart([0, 125000, 1250000]));
    expect(text('.ch-line-head b')).toBe('1,250,000');
    show(chart([0, 4, 5]));
    expect(ticks()).toContain('2.5');
  });
});

describe('small charts', () => {
  it('Sparkline leaves out values that are no numbers', () => {
    show(<Sparkline values={[1, NaN, 3]} />);
    expect(find('path').getAttribute('d')).not.toContain('NaN');
    show(<Sparkline values={[NaN, 3]} />);
    expect(document.querySelector('svg')).toBeNull();
  });

  it('StrategyBar draws nothing without a strategy', () => {
    show(<StrategyBar mix={[]} />);
    expect(app.innerHTML).toBe('');
  });

  it('PriceBar draws the price above the dot, where both can be seen when they are equal', () => {
    show(<PriceBar price={{ kind: 'call', needed: 0.33, had: 0.33, playsLike: 0.33 }} />);
    expect(find('.ch-price-track').lastElementChild?.className).toBe('ch-price-need');
  });

  it('PriceBar has the right words for a price of nothing', () => {
    show(<PriceBar price={{ kind: 'call', needed: 0, had: 0.4, playsLike: 0.4 }} />);
    expect(text('.ch-price-words')).toBe('You had 40%Nothing to pay');
    show(<PriceBar price={{ kind: 'bet', foldsNeeded: 0, folds: 0.4, equityWhenCalled: 0.6 }} />);
    expect(text('.ch-price-words')).toBe('They fold 40%No folds needed');
  });

  it('PriceBar shows a chance that nobody can know exactly as a span, on neither side of a price in it', () => {
    const price = { kind: 'call', needed: 0.4, had: 0.38, playsLike: null, span: [0.3, 0.45] } as const;
    show(<PriceBar price={price} />);
    expect(text('.ch-price-words')).toBe('You had 30 to 45%Needed 40%');
    expect(document.querySelector('.ch-price-span')).not.toBeNull();
    expect(find('.ch-price').dataset.enough).toBe('close');
    show(<PriceBar price={{ ...price, needed: 0.2 }} />);
    expect(find('.ch-price').dataset.enough).toBe('true');
    show(<PriceBar price={{ kind: 'call', needed: 0.4, had: 0.38, playsLike: null }} />);
    expect(text('.ch-price-words')).toBe('You had 38%Needed 40%');
    expect(document.querySelector('.ch-price-span')).toBeNull();
  });

  it('print the parts of one whole so that they add up to 100', () => {
    const percents = (selector: string) => [...document.querySelectorAll(selector)].map((el) => el.textContent);
    const mix = [0.334, 0.333, 0.333, 0].map((share, i) => ({ label: `Bet ${i}`, color: '#FF8C42', share }));
    show(<StrategyBar mix={mix} chosen={3} />);
    expect(percents('.ch-mix-part')).toEqual(['34%', '33%', '33%', '0%']); // the last one only because the player chose it
    expect(percents('.ch-legend b')).toEqual(percents('.ch-mix-part'));

    show(<BarList whole items={mix.map(({ label, share }) => ({ key: label, label, you: share, target: 0.25 }))} />);
    expect(percents('.ch-bars-values b')).toEqual(['34%', '33%', '33%', '0%']);
    show(<BarList items={[{ key: 'vpip', label: 'Plays', you: 0.334, target: null }, { key: 'pfr', label: 'Raises', you: null }]} />);
    expect(percents('.ch-bars-values')).toEqual(['33%', 'no data']); // two habits are no whole
  });

  it('DecisionSummary says in the middle of the ring what the rows beside it add up to', () => {
    show(<DecisionSummary byGrade={{ best: 334, good: 333, inaccuracy: 333, mistake: 0, blunder: 0 }} />);
    expect(text('.ch-ring-center')).toBe('67%good');
    expect([...document.querySelectorAll('.ch-grades .t-2')].map((el) => el.textContent)).toEqual(['34%', '33%', '33%', '0%', '0%']);
    show(<DecisionSummary byGrade={{ best: 999, good: 0, inaccuracy: 0, mistake: 0, blunder: 1 }} />);
    expect(text('.ch-ring-center')).toBe('>99%good');
    show(<DecisionSummary byGrade={{ best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 }} />);
    expect(text('.ch-ring-center')).toBe('–good');
  });

  it('DecisionSummary separates the thousands', () => {
    show(<DecisionSummary byGrade={{ best: 12480, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 }} />);
    expect(text('.ch-grades b')).toBe('12,480');
  });
});
