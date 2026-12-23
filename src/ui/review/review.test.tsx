// @vitest-environment jsdom
import * as fc from 'fast-check';
import { act, StrictMode } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DecisionFacts } from '@/brain/types';
import { anyDecision, anyLevel } from '@/coach/arbitrary';
import { BAD_BEAT, fixture, MISSED_VALUE } from '@/coach/fixtures';
import { reviewDecision } from '@/coach/review';
import { decision, option, villain } from '@/coach/testing';
import type { HandReview, Level } from '@/coach/types';
import { formatPercent } from '@/poker/format';
import { changeSettings } from '@/store/settings';
import { HintCard } from './HintCard';
import { ReviewCard } from './ReviewCard';
import { ReviewBody, ReviewSheet } from './ReviewSheet';
import type { ReviewCardProps } from './types';
import { VerdictPill } from './VerdictPill';
import { formatAverageWithUnit } from './words';

const WIDTH = 374;
let root: Root;
let app: HTMLElement;
const define = (name: 'clientWidth' | 'offsetHeight' | 'offsetWidth', value: number) => Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => value });

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // jsdom has no layout, so it has none of these
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(performance, 'now').mockReturnValue(1000);
  vi.spyOn(console, 'error');
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.scrollIntoView = () => {};
  // A smooth movement takes its time: the tests make its steps themselves.
  Element.prototype.scrollTo = function (this: Element, to?: ScrollToOptions | number) {
    if (typeof to === 'object' && to.behavior !== 'smooth') this.scrollLeft = to.left ?? 0;
  };
  define('clientWidth', WIDTH);
  define('offsetWidth', 36);
  define('offsetHeight', 100);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  app = document.createElement('div');
  app.id = 'root';
  document.body.append(app);
  root = createRoot(app);
  changeSettings({ units: 'bb', level: 'standard', keyboard: true });
});

afterEach(() => {
  act(() => root.unmount());
  app.remove();
  expect(console.error).not.toHaveBeenCalled();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const name of ['clientWidth', 'offsetWidth', 'offsetHeight']) Reflect.deleteProperty(HTMLElement.prototype, name);
});

const show = (ui: ReactNode) => act(() => root.render(<StrictMode>{ui}</StrictMode>));
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const find = (selector: string): HTMLElement => {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`nothing matches ${selector}`);
  return el;
};
/** A button by its name, as somebody without eyes finds it. */
const named = (name: string): HTMLElement => {
  const el = all('button').find((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').startsWith(name));
  if (!el) throw new Error(`no button "${name}"`);
  return el;
};
/** Clicks `after` ms after the screen was opened. */
const click = (el: HTMLElement, after = 5000) =>
  act(() => el.dispatchEvent(Object.defineProperty(new MouseEvent('click', { bubbles: true, cancelable: true }), 'timeStamp', { value: 1000 + after })));
const press = (key: string, on: Element = document.body, init: KeyboardEventInit = {}) =>
  act(() => on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })));
const dots = () => all('.rv-dot');
const openDot = () => dots().findIndex((dot) => dot.getAttribute('aria-checked') === 'true');
/** The text of an element without what is only drawn. */
function spoken(selector: string): string {
  const copy = find(selector).cloneNode(true) as HTMLElement;
  for (const el of copy.querySelectorAll('[aria-hidden=true]')) el.remove();
  return (copy.textContent ?? '').trim();
}
const title = () => spoken('[role=dialog] h2');

const REVIEW = MISSED_VALUE.review;
const COST = `costs about ${formatAverageWithUnit(REVIEW.decisions[3].verdict.loss, { units: 'bb', bb: MISSED_VALUE.hand.config.bb })}`;
const { config } = MISSED_VALUE.hand;
/** A hand of one decision. */
const single = (facts: DecisionFacts, level: Level = 'standard', change: Partial<HandReview> = {}): HandReview => ({ ...REVIEW, handId: 'one', decisions: [reviewDecision(facts, level)], focus: 0, luck: [], ...change });

function openCard(review: HandReview = REVIEW, change: Partial<ReviewCardProps> = {}) {
  const calls = { onAll: vi.fn(), onRetry: vi.fn(), onNext: vi.fn(), onClose: vi.fn() };
  show(<ReviewCard review={review} bb={config.bb} {...calls} {...change} />);
  return calls;
}

describe('ReviewCard', () => {
  it('opens with the decision that cost the most: verdict, street, play, cost', () => {
    openCard();
    expect(title()).toBe(`BlunderRiverStrong hand: bet${COST}`);
    expect(openDot()).toBe(REVIEW.focus);
  });

  it('steps through the decisions with the dots and with the arrow keys, wherever the focus is', () => {
    openCard();
    click(dots()[0]);
    expect(title()).toMatch(/^BestPreflop/);
    press('ArrowRight');
    press('ArrowRight');
    expect(title()).toMatch(/^\w+Turn/);
    press('ArrowLeft');
    expect(openDot()).toBe(1);
    press('End', dots()[1]);
    expect(openDot()).toBe(dots().length - 1);
    press('ArrowRight');
    expect(openDot()).toBe(dots().length - 1);
  });

  it('leaves the arrow keys to others when it is told to, or when they belong to a shortcut', () => {
    openCard();
    press('ArrowLeft', document.body, { altKey: true });
    act(() => changeSettings({ keyboard: false }));
    press('ArrowLeft');
    expect(openDot()).toBe(REVIEW.focus);
  });

  it('retries and explains the decision on show', () => {
    const { onRetry, onAll } = openCard();
    click(dots()[1]);
    click(named('Retry'));
    click(named('All streets'));
    expect([onRetry.mock.calls, onAll.mock.calls]).toEqual([[[1]], [[1]]]);
  });

  it('ignores a finger that is still busy with the buttons it covers', () => {
    const { onNext, onRetry } = openCard();
    click(named('Next hand'), 400);
    click(named('Retry'), 200);
    expect([onNext, onRetry].map((f) => f.mock.calls.length)).toEqual([0, 0]);
    click(named('Next hand'), 700);
    expect(onNext).toHaveBeenCalledOnce();
  });

  it('tells screen readers what it shows, and again when that changes', () => {
    openCard();
    expect(find('.rv-card [role=status]').textContent).toBe(`River: Blunder, ${COST}. Strong hand: bet.`);
    click(dots()[0]);
    expect(find('.rv-card [role=status]').textContent).toMatch(/^Preflop: Best/);
  });

  it('sums up a hand without mistakes, and still opens its decisions', () => {
    openCard(BAD_BEAT.review);
    expect(title()).toBe('No mistakesBad beat');
    expect(openDot()).toBe(-1);
    expect(all('button').some((b) => b.textContent === 'Retry')).toBe(false);
    click(dots()[0]);
    expect(title()).toContain('Preflop');
    named('Retry');
  });

  it('says in one line what an ordinary hand comes down to', () => {
    const facts = decision({ toCall: 400, pot: 1200, equity: 0.35, options: [option('fold', { freq: 1 }), option('call', { to: 400, ev: -140 })] });
    openCard(single(facts, 'standard', { outcome: { tone: 'good', label: 'Clean', text: 'A clean fold, with nothing to improve.' } }));
    expect(title()).toBe('No mistakesA clean fold, with nothing to improve.');
    // The price alone would make the fold look wrong.
    expect(find('.rv-card-body .rv-win').textContent).toBe('Flop fold: needed 25%, had 35%, plays like 16%');
  });

  it('can do without a next hand, a retry and even without a decision', () => {
    const { onClose } = openCard({ ...REVIEW, decisions: [], focus: -1, luck: [] }, { onNext: undefined, onRetry: undefined });
    expect(dots()).toEqual([]);
    expect(all('.rv-buttons button').map((b) => b.textContent?.trim())).toEqual(['Done']);
    click(named('Done'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('starts anew with the next hand', () => {
    openCard();
    click(dots()[0]);
    openCard({ ...REVIEW, handId: 'next' });
    expect(openDot()).toBe(REVIEW.focus);
  });

  describe('moves its pages', () => {
    const track = () => find('.rv-pager');
    const scroll = (page: number) =>
      act(() => {
        track().scrollLeft = page * WIDTH;
        track().dispatchEvent(new Event('scroll'));
      });
    const touch = () => act(() => track().dispatchEvent(new Event('pointerdown', { bubbles: true })));

    it('and opens the one a finger has brought into view', () => {
      openCard();
      expect(track().scrollLeft).toBe(REVIEW.focus * WIDTH);
      scroll(REVIEW.focus - 0.6);
      expect(openDot()).toBe(REVIEW.focus - 1);
    });

    it('but none that it only passes after a tap', () => {
      openCard();
      click(dots()[0]);
      scroll(1.2);
      expect(openDot()).toBe(0);
      scroll(0);
      scroll(0.8);
      expect(openDot()).toBe(1);
    });

    it('and lets the tap count when the movement gets stuck', () => {
      openCard();
      click(dots()[0]);
      scroll(2);
      wait(1000);
      expect([openDot(), track().scrollLeft]).toEqual([0, 0]);
    });

    it('and follows a finger that stops the movement', () => {
      openCard();
      click(dots()[0]);
      scroll(1.8);
      touch();
      scroll(2);
      wait(1000);
      expect([openDot(), track().scrollLeft]).toEqual([2, 2 * WIDTH]);
    });
  });

  it('stays on its decision when the phone is turned, even if the browser snaps to another page', () => {
    openCard();
    click(dots()[2]);
    wait(1000);
    const track = find('.rv-pager');
    define('clientWidth', WIDTH / 2);
    act(() => {
      track.scrollLeft = 3 * (WIDTH / 2);
      track.dispatchEvent(new Event('scroll'));
    });
    expect([openDot(), track.scrollLeft]).toEqual([2, 2 * (WIDTH / 2)]);
  });

  it('never says that a hand plays like a sure win', () => {
    // The coach cuts the value of the strongest hands at the whole pot.
    const facts = fixture('kings-flat');
    openCard(single(facts));
    expect(find('.rv-card-body').textContent).toContain(`You had ${formatPercent(facts.equity)}`);
    expect(find('.rv-card-body').textContent).not.toContain('Plays like');
  });

  it('compares no price with the chance against everybody who has yet to act', () => {
    const limp = (villains: DecisionFacts['villains']) =>
      single(decision({ street: 0, spot: 'open', pot: 150, toCall: 100, equity: 0.19, chosen: 1, villains, options: [option('fold', { freq: 0.5 }), option('call', { to: 100, freq: 0.5, ev: 2 }), option('raise', { to: 250, ev: 1 })] }));
    const crowd = limp([villain({ seat: 1 }), villain({ seat: 2 }), villain({ seat: 3 })]);
    openCard(crowd);
    expect(find('.rv-card').textContent).not.toContain('19%');
    press('ArrowRight');
    expect(find('.rv-card').textContent).not.toContain('19%');
    show(<ReviewBody review={crowd} config={config} decision={0} onDecision={() => {}} />);
    expect(document.body.textContent).not.toMatch(/19%|Your chances/);
    // The last player behind is an opponent like any other.
    openCard(limp([villain()]));
    expect(find('.rv-card').textContent).toContain('19%');
  });

  it('says nothing about cards to come on the river', () => {
    // Among several players the value of a call is an estimate and can be far from the bare chance.
    const call = (street: DecisionFacts['street']) =>
      single(decision({ street, tier: 'multiway', pot: 1800, toCall: 600, equity: 0.3, chosen: 1, options: [option('fold', { freq: 0.5 }), option('call', { to: 600, freq: 0.5, ev: -100 })] }));
    openCard(call(2));
    expect(find('.rv-card').textContent).toMatch(/plays like/i);
    openCard(call(3));
    expect(find('.rv-card').textContent).toContain('30%');
    expect(find('.rv-card').textContent).not.toMatch(/plays like/i);
  });
});

describe('ReviewSheet', () => {
  const sheet = (start: number, change: Partial<Parameters<typeof ReviewSheet>[0]> = {}) => <ReviewSheet open onClose={() => {}} review={REVIEW} config={config} start={start} {...change} />;

  it('opens at the asked decision, and again at the next one asked for', () => {
    show(sheet(1));
    expect(openDot()).toBe(1);
    press('ArrowRight');
    expect(openDot()).toBe(2);
    show(sheet(1, { open: false }));
    wait(1000);
    show(sheet(0));
    expect(openDot()).toBe(0);
  });

  it('keeps the part of the review while the decision changes', () => {
    show(sheet(3));
    click(all('[role=radio]').find((el) => el.textContent === 'Range')!);
    click(dots()[2]);
    expect(find('.rv-story').textContent).toContain('Range against range');
  });

  it('plays on from the decision on show', () => {
    const onRetry = vi.fn();
    show(sheet(3, { onRetry }));
    click(dots()[2]);
    click(named('Play on from here'));
    expect(onRetry.mock.calls).toEqual([[2]]);
  });
});

describe('ReviewBody', () => {
  const body = (review: HandReview, at: number, onDecision: (n: number) => void = () => {}) => <ReviewBody review={review} config={config} decision={at} onDecision={onDecision} />;
  const tab = (name: string) => click(all('[role=radio]').find((el) => el.textContent === name)!);

  it('leaves the decision to the page around it', () => {
    const onDecision = vi.fn();
    show(body(REVIEW, 0, onDecision));
    click(dots()[2]);
    expect(onDecision.mock.calls).toEqual([[2]]);
    expect(openDot()).toBe(0);
    show(body(REVIEW, 99));
    expect(openDot()).toBe(REVIEW.decisions.length - 1);
  });

  it('has only the luck to tell where nothing was decided', () => {
    show(body({ ...REVIEW, decisions: [], focus: -1 }, 0));
    expect(dots()).toEqual([]);
    expect(find('.rv-story').textContent).toContain(REVIEW.outcome.text);
    expect(find('.rv-story').textContent).not.toContain('Your decisions');
  });

  it('lists every play with its value, the best one first and the own one marked', () => {
    show(body(REVIEW, 3));
    const rows = all('.rv-table tbody tr').map((row) => [...row.children].map((cell) => cell.textContent));
    expect(rows[0].at(-1)).toBe('best');
    expect(rows).toHaveLength(REVIEW.decisions[3].facts.options.length);
    expect(find('.rv-table [data-mine]').textContent).toMatch(/^CheckYou/);
  });

  it('shows the hands of every opponent, but none before anybody has acted', () => {
    const villains = ['Kit', 'Mara', 'Theo', 'Ada', 'Valentina'].map((name, i) => villain({ name, seat: i + 1, beaten: i / 10, classes: [{ key: 'set', share: 0.004, beaten: 0 }, { key: 'nothing', share: 0.996, beaten: 0.9 }] }));
    const options = [option('check', { freq: 1 })];
    show(body(single(decision({ options, villains })), 0));
    tab('Range');
    click(named('Theo'));
    expect(find('.rv-tab').textContent).toContain('You are ahead of 20% of these hands right now.');
    expect(all('.ch-bars-label').map((el) => el.textContent)).toEqual(['Nothing yet']);

    show(body(single(decision({ street: 0, spot: 'open', options: [option('fold', { freq: 1 }), option('raise', { to: 250 })], villains })), 0));
    expect(() => named('Theo')).toThrow();
  });
});

describe('HintCard', () => {
  const facts = { ...fixture('hint'), chosen: -1 };

  it('says at once that it is working, then what to do and what it is worth', () => {
    const onClose = vi.fn();
    show(<HintCard facts={null} onClose={onClose} />);
    expect(title()).toBe('HintThinking it through');
    show(<HintCard facts={facts} onClose={onClose} />);
    expect(title()).toContain(reviewDecision(facts, 'standard').text.headline);
    expect(find('.rv-versus').textContent).toMatch(/^Best/);
    expect(document.body.textContent).not.toMatch(/You (Bet|Check|Call|Fold|Raise)/);
    click(named('Close'));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('VerdictPill', () => {
  it('names street, grade and cost, and is a button only where it leads somewhere', () => {
    const onClick = vi.fn();
    show(<VerdictPill decision={REVIEW.decisions[3]} bb={config.bb} />);
    expect(spoken('.rv-pill')).toBe(`River: Blunder${COST}`);
    expect(all('button')).toEqual([]);
    show(<VerdictPill decision={REVIEW.decisions[3]} bb={config.bb} onClick={onClick} />);
    click(find('button'));
    expect(onClick).toHaveBeenCalledOnce();
  });
});

it('has words and numbers for every decision, at every level and in both units', async () => {
  const isClean = () => expect(document.body.textContent).not.toMatch(/NaN|undefined|null|Infinity|\[object|[−+]\$?0(?![.\d])/);
  await fc.assert(
    fc.property(anyDecision, anyLevel, fc.constantFrom('bb' as const, 'money' as const), (facts, level, units) => {
      act(() => changeSettings({ units, level }));
      const review = single(facts, level);
      show(<ReviewCard key="card" review={review} bb={facts.bb} onAll={() => {}} onRetry={() => {}} onClose={() => {}} />);
      isClean();
      show(<HintCard key="hint" facts={{ ...facts, chosen: -1 }} onClose={() => {}} />);
      isClean();
      show(<ReviewBody key="body" review={review} config={config} decision={0} onDecision={() => {}} />);
      isClean();
      for (const name of ['Range', 'Luck']) {
        click(all('[role=radio]').find((el) => el.textContent === name)!);
        isClean();
      }
    }),
    { numRuns: 60 },
  );
});
