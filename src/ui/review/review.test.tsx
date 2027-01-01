// @vitest-environment jsdom
import * as fc from 'fast-check';
import { act, StrictMode } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DecisionFacts } from '@/brain/types';
import { anyDecision, anyLevel, anyReadDecision } from '@/coach/arbitrary';
import { BAD_BEAT, fixture, MISSED_VALUE } from '@/coach/fixtures';
import { chanceText } from '@/coach/price';
import { reviewDecision } from '@/coach/review';
import { decision, option, villain } from '@/coach/testing';
import type { HandReview, Level, ReviewedDecision } from '@/coach/types';
import { formatPercent } from '@/poker/format';
import { changeSettings } from '@/store/settings';
import { describe as readOut } from './Dot';
import { HintCard } from './HintCard';
import { ReviewCard } from './ReviewCard';
import { ReviewBody, ReviewSheet } from './ReviewSheet';
import { againstOtis, followed, goodRead, missed } from './testing';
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
/** The best move, the second best and the own one, as they are drawn on the open page. */
const rows = () => [...([...all('.rv-page:not([inert]) .rv-moves'), ...all('.rv-moves')][0]?.querySelectorAll('dl > div') ?? [])].map((row) => row.textContent);

const REVIEW = MISSED_VALUE.review;
const COST = `costs about ${formatAverageWithUnit(REVIEW.decisions[3].verdict.loss, { units: 'bb', bb: MISSED_VALUE.hand.config.bb })}`;
const { config } = MISSED_VALUE.hand;
const handOf = (...decisions: readonly ReviewedDecision[]): HandReview => ({ ...REVIEW, handId: 'one', decisions, focus: 0, luck: [] });
/** A hand of one decision. */
const single = (facts: DecisionFacts, level: Level = 'standard', change: Partial<HandReview> = {}): HandReview => ({ ...handOf(reviewDecision(facts, level)), ...change });
/** Balanced play has nothing to object, and nothing more can be won from these players. */
const FINE = missed(1, { gainBb: 0 });

function openCard(review: HandReview = REVIEW, change: Partial<ReviewCardProps> = {}) {
  const calls = { onAll: vi.fn(), onRetry: vi.fn(), onNext: vi.fn(), onClose: vi.fn() };
  show(<ReviewCard review={review} bb={config.bb} {...calls} {...change} />);
  return calls;
}

describe('ReviewCard', () => {
  it('opens with the decision that cost the most: verdict, street, play', () => {
    openCard();
    expect(title()).toBe('BlunderRiverStrong hand: bet');
    expect(openDot()).toBe(REVIEW.focus);
  });

  it('answers first of all what would have been best, what second best, and how far behind the own play is', () => {
    const facts = decision({ street: 3, pot: 1200, toCall: 600, chosen: 0, options: [option('fold'), option('call', { to: 600, ev: 300, freq: 1 }), option('raise', { to: 2400, ev: 220 })] });
    openCard(single(facts));
    expect(find('.rv-page').firstElementChild?.className).toBe('rv-moves');
    expect(rows()).toEqual(['Best moveCall', 'Second bestRaise to 24\u22120.8 bb', 'YouFold\u22123 bb']);
    openCard(single({ ...facts, chosen: 2 }, 'standard', { handId: 'two' }));
    expect(rows()).toEqual(['Best moveCall', 'Second bestRaise to 24You\u22120.8 bb']);
    expect(find('.rv-moves > .sr-only').textContent).toBe('Best move: call. Second best: raise to 24, your play, 0.8 big blinds behind.');
  });

  it('says the cost once: in the row of the player or, where that speaks in words, beside the headline', () => {
    openCard();
    expect(all('.rv-card .rv-cost')).toEqual([]);
    const cost = COST.replace('costs about ', '');
    expect(rows().filter((row) => row.includes(cost))).toHaveLength(1);
    act(() => changeSettings({ level: 'beginner' }));
    expect(title()).toBe(`BlunderRiverStrong hand: bet${COST}`);
    expect(rows().join()).not.toMatch(/ bb/);
    expect(rows().join()).toContain('much worse');
  });

  it('spares beginners the bar of what balanced play does how often', () => {
    openCard();
    expect(all('.rv-page .ch-mix')).not.toEqual([]);
    act(() => changeSettings({ level: 'beginner' }));
    expect(all('.rv-page .ch-mix')).toEqual([]);
  });

  it('names no cost that would be printed as 0', () => {
    openCard(single(decision({ toCall: 0, chosen: 0, options: [option('fold'), option('check', { ev: 2, freq: 1 })] })));
    expect(title()).toBe('BlunderFlopChecking was free');
    expect(find('.rv-card [role=status]').textContent).toBe('Flop: Blunder. Checking was free. Best move: check. You: fold, much worse.');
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
    expect(find('.rv-card [role=status]').textContent).toMatch(/^River: Blunder\. Strong hand: bet\. Best move: bet .+ Second best: check, your play, [\d.]+ big blinds behind\.$/);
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

  it('does not say "no mistakes" over another play that looks far better, but opens with it and says why it is none', () => {
    const rough = decision({
      street: 3,
      tier: 'estimate',
      pot: 15000,
      toCall: 5000,
      equity: 0.29,
      behind: 1,
      chosen: 0,
      options: [option('fold', { freq: 0.02 }), option('call', { to: 5000, ev: 750, freq: 0.98, noise: 400 })],
    });
    const calm = decision({ options: [option('check', { freq: 1 }), option('bet', { to: 400, ev: -100 })] });
    changeSettings({ level: 'beginner' });
    openCard({ ...handOf(...[calm, rough, calm].map((facts) => reviewDecision(facts, 'beginner'))), focus: 0 });
    expect(openDot()).toBe(1);
    expect(title()).toBe('GoodRiverUnusual, and calling looks better');
    expect(rows()).toEqual(['Best moveCall', 'Second bestFoldYouprobably worse']);
    expect(find('.rv-page:not([inert]) .rv-text').textContent).toContain('too rough to call this a mistake');
    openCard({ ...handOf(reviewDecision(calm, 'beginner')), handId: 'calm' });
    expect(title()).toMatch(/^No mistakes/);
  });

  it('says in one line what an ordinary hand comes down to', () => {
    const facts = decision({ toCall: 400, pot: 1200, equity: 0.35, options: [option('fold', { freq: 1 }), option('call', { to: 400, ev: -140 })] });
    openCard(single(facts, 'standard', { outcome: { tone: 'good', label: 'Clean', text: 'A clean fold, with nothing to improve.' } }));
    expect(title()).toBe('No mistakesA clean fold, with nothing to improve.');
    // The price alone would make the fold look wrong.
    expect(find('.rv-card-body .rv-win').textContent).toBe('Flop fold: needed 25%, had 35%, plays like 16%');
    expect(rows()).toEqual(['Best moveFoldYou', 'Second bestCall\u22121.4 bb']);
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

  it('gives a win chance that nobody can know exactly as a span, and says that the call costs at least so much', () => {
    const facts = fixture('hero-call');
    openCard(single(facts));
    const card = find('.rv-card').textContent;
    expect(card).toContain(`You had ${chanceText(facts)}`);
    expect(chanceText(facts)).toMatch(/^\d+ to \d+%$/);
    expect(card).toMatch(/at least −\d/);
    expect(rows()[1]).toMatch(/^Second bestCallYouat least \u22120\.\d bb$/);
    expect(readOut(reviewDecision(facts, 'standard'), { units: 'bb', bb: facts.bb })).toMatch(/^River: Inaccuracy, costs at least \d/);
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

  describe('against players with a style of their own', () => {
    it('says in a line what would have earned more, which leads to the full review of this decision', () => {
      const { onAll } = openCard({ ...handOf(FINE, missed()), focus: 1 });
      const line = named('Against Otis: bet bigger. Gains about 1.9 bb');
      expect(line.textContent).toContain('+1.9 bb');
      click(line, 200);
      expect(onAll).not.toHaveBeenCalled();
      click(line);
      expect(onAll.mock.calls).toEqual([[1, true]]);
      expect(find('.rv-card [role=status]').textContent).toContain('Against Otis: bet bigger. Gains about 1.9 bb.');
    });

    it('opens with it, although the hand was without mistakes', () => {
      openCard({ ...handOf(FINE, FINE, missed(), FINE), focus: 2 });
      expect(openDot()).toBe(2);
      openCard({ ...handOf(FINE, FINE), handId: 'other' });
      expect(openDot()).toBe(-1);
      expect(all('.rv-read-line')).toEqual([]);
    });

    it('gives the reason of a hint that was followed, and says whom the moves are for that name another play', () => {
      openCard(handOf(followed()));
      expect(rows()).toEqual(['Best moveBet 4', 'Second bestBet 9You\u22120.7 bb']);
      expect(find('.rv-moves').firstElementChild?.textContent).toBe('In balanced play');
      expect(named('Against Otis: right to bet bigger. Gains about 1.9 bb').textContent).toContain('+1.9 bb');
      openCard({ ...handOf(missed()), handId: 'missed' });
      expect(find('.rv-card').textContent).not.toContain('In balanced play');
    });

    it('opens with the fold that ended the hand where only these players made it right', () => {
      const fold = decision({
        street: 3,
        pot: 1800,
        toCall: 600,
        equity: 0.27,
        villains: [villain({ name: 'Otis' })],
        options: [option('fold', { freq: 0.4 }), option('call', { to: 600, ev: 48, freq: 0.6 })],
        offPolicy: true,
        reads: { players: [{ seat: 1, style: 'nit' }], equity: 0.05, options: [{ freq: 1, ev: 0, noise: 0, response: null }, { freq: 0, ev: -480, noise: 0, response: null }] },
      });
      openCard({ ...handOf(FINE, reviewDecision(fold, 'standard')), focus: 0 });
      expect(openDot()).toBe(1);
      expect(rows()[0]).toBe('Best moveCall');
      expect(all('.rv-page:not([inert]) .rv-read-line').map((line) => line.textContent).join()).toMatch(/\+4\.8 bb/);
    });

    it('lets nobody press the line of a page that is out of sight', () => {
      openCard({ ...handOf(missed(), missed(0)), focus: 1 });
      const isOff = () => all('.rv-page').map((page) => page.hasAttribute('inert'));
      expect(isOff()).toEqual([true, false]);
      click(dots()[0]);
      expect(isOff()).toEqual([false, true]);
    });

    it('praises a good read, with the numbers that made it right and without those that speak against it', () => {
      openCard(handOf(goodRead()));
      expect(title()).toBe('Good readRiverGood read: bet bigger');
      expect(dots()).toEqual([]);
      const card = find('.rv-card-body');
      expect(card.textContent).toContain('They fold 12%');
      expect(card.textContent).toContain('Win chance 72%');
      expect(find('.rv-moves .rv-read-line').textContent).toBe('Against Otis');
      expect(rows()).toEqual(['Best moveBet 9You', 'Second bestBet 4\u22121.9 bb']);
      expect(all('.rv-page .ch-mix')).toEqual([]);
      expect(find('.rv-card [role=status]').textContent).toMatch(/^River: Good read\. .*Best move: bet 9, your play\. /);
    });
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

  it('has the same moves at the top, and the cost only there', () => {
    show(body(REVIEW, 3));
    const inReview = rows();
    expect(spoken('.rv-verdict .rv-head')).toBe('BlunderRiverStrong hand: bet');
    openCard();
    click(dots()[3]);
    expect(rows()).toEqual(inReview);
  });

  it('lists every play with its value, the best one first and the own one marked', () => {
    show(body(REVIEW, 3));
    const rows = all('.rv-table tbody tr').map((row) => [...row.children].map((cell) => cell.textContent));
    expect(rows[0].at(-1)).toBe('best');
    expect(rows).toHaveLength(REVIEW.decisions[3].facts.options.length);
    expect(find('.rv-table [data-mine]').textContent).toMatch(/^CheckYou/);
  });

  it('says that the stack among the numbers is the smaller one, not what the player has in front', () => {
    const facts = decision({ stack: 5200, effective: 4400, options: [option('check', { freq: 1 }), option('bet', { to: 400 })] });
    show(body(single(facts), 0));
    const stack = all('.rv-figures > div').find((el) => el.textContent.includes('44 bb'))!;
    expect(stack.querySelector('dt')!.textContent).toBe('Stack in play');
    const panel = document.getElementById(stack.querySelector('button')!.getAttribute('popovertarget')!)!;
    act(() => panel.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState: 'open' })));
    expect(panel.textContent).toContain('your own stack or, if that is less, what the deepest opponent can match');
  });

  it('has the same percents of a mix in the bar, in the table and in the text', () => {
    const options = [option('check', { ev: 500, freq: 0.8645 }), option('bet', { to: 400, ev: 499, freq: 0.0815 }), option('bet', { to: 900, ev: 498, freq: 0.054 })];
    show(body(single(decision({ street: 3, pot: 1200, chosen: 1, options })), 0));
    expect(find('.rv-mix [role="img"]').getAttribute('aria-label')).toBe('Bet 9 5%; Bet 4 8%, your play; Check 87%');
    expect(all('.rv-table tbody tr').map((row) => row.children[1].textContent)).toEqual(['87%', '8%', '5%']);
    expect(find('.rv-verdict .rv-body').textContent).toMatch(/ 13% of the time/);
  });

  it('gives a chance that nobody knows exactly as a span among the numbers as well', () => {
    const facts = fixture('hero-call');
    show(body(single(facts), 0));
    const had = all('.rv-figures > div').find((el) => el.textContent.startsWith('You had'))!;
    expect(had.textContent).toBe(`You had${chanceText(facts)}`);
    expect(chanceText(facts)).toMatch(/^\d+ to \d+%$/);
  });

  it('writes dollars with cents in the whole column or nowhere in it', () => {
    changeSettings({ units: 'money' });
    show(body(handOf(missed(0)), 0));
    const column = (n: number) => all(`.rv-table tbody td:nth-child(${n})`).map((cell) => cell.textContent);
    expect(column(3)).toEqual(['+5.60', '+5.00', '+3.00', '\u22122.00']);
    expect(column(4)).toEqual(['best', '\u22120.60', '\u22122.60', '\u22127.60']);
    expect(all('.rv-shifts .rv-shift-is').slice(2).map((el) => el.textContent)).toEqual(['\u2212$52.00', '+$9.80', '+$7.90', '+$6.20']);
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

  describe('against players with a style of their own', () => {
    const shifts = () => all('.rv-shifts li').map((row) => row.textContent);

    it('says what changes, with every number beside the one of balanced play', () => {
      show(body(handOf(missed()), 0));
      const section = find('.rv-read').textContent;
      expect(section).toMatch(/^Against OtisBet bigger\+1\.9 bbOtis calls far too much/);
      expect(shifts()).toEqual([
        'They fold to 912%, in balanced play 45%',
        'Win when called62%, in balanced play 45%',
        'All-in−52, in balanced play −2',
        'Bet 9+9.8, in balanced play +3',
        'Bet 4You+7.9, in balanced play +5.6',
        'Check+6.2, in balanced play +5',
      ]);
      expect(find('.rv-note').textContent).toContain('except those under “Against Otis”');
      // The table above it keeps every number of balanced play.
      expect(all('.rv-table tbody tr')).toHaveLength(4);
    });

    it('keeps the reason and the gain of a hint that was followed', () => {
      show(body(handOf(followed()), 0));
      expect(find('.rv-verdict .rv-moves').firstElementChild?.textContent).toBe('In balanced play');
      expect(find('.rv-read').textContent).toMatch(/^Against OtisRight to bet bigger\+1\.9 bb/);
    });

    it('speaks of the bet it is about, and of everybody where several can fold', () => {
      const several = missed(1, { best: 0, body: 'Otis and Gus fold to this bet 5% of the time, not 40%.' });
      show(body(handOf({ ...several, facts: { ...several.facts, opponents: 2 } }), 0));
      expect(shifts()[0]).toBe('All fold to 45%, in balanced play 40%');
    });

    it('keeps the words of a review whose numbers are gone', () => {
      const { reads, ...facts } = againstOtis(1);
      show(body(handOf({ ...missed(), facts }), 0));
      expect(reads).toBeDefined();
      expect(find('.rv-read').textContent).toContain('Otis calls far too much');
      expect(shifts()).toEqual([]);
    });

    it('has no such section against anybody else', () => {
      for (const reads of [null, undefined]) {
        show(body(handOf({ ...missed(), reads }), 0));
        expect(all('.rv-read')).toEqual([]);
        expect(document.body.textContent).toContain('Otis has habits. These numbers assume balanced play.');
      }
    });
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
    expect(rows()[0]).toMatch(/^Best move/);
    expect(rows().join()).not.toContain('You');
    expect(document.body.textContent).not.toMatch(/You (Bet|Check|Call|Fold|Raise)/);
    click(named('Close'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('leads with what earns more against these very players, and names balanced play beside it', () => {
    show(<HintCard facts={againstOtis(-1)} onClose={() => {}} />);
    const { reads, text } = reviewDecision(againstOtis(-1), 'standard');
    expect(title()).toBe(`Hint against OtisRiver${reads?.headline}+1.9 bb`);
    const hint = find('.rv-hint-body').textContent;
    expect(hint).toContain(reads?.body);
    expect(hint).toContain('Win chance 72%');
    expect(hint?.toLowerCase()).toContain(`balanced play: ${text.headline.toLowerCase().replace(': ', ', ')}.`);
    expect(find('.rv-versus').textContent).toBe('BestBet 9+9.8 bbBalancedBet 4+7.9 bb');
  });

  it('warns that the numbers leave out their habits where nobody could find out what those change', () => {
    const { reads } = againstOtis(-1);
    // There was no time, or the result cannot be true: somebody who calls with anything holds nothing but good hands.
    for (const unknown of [null, reads && { ...reads, equity: 0.1 }]) {
      show(<HintCard key={String(unknown)} facts={againstOtis(-1, { reads: unknown })} onClose={() => {}} />);
      expect(find('.rv-hint-body').textContent).toContain('Otis has habits. These numbers assume balanced play.');
    }
    show(<HintCard facts={againstOtis(-1, { reads: null, offPolicy: false })} onClose={() => {}} />);
    expect(find('.rv-hint-body').textContent).not.toContain('habits');
  });

  it('stays with balanced play where these players change nothing', () => {
    const { reads, ...facts } = againstOtis(-1);
    show(<HintCard facts={{ ...facts, reads: reads && { ...reads, options: facts.options.map(({ freq, ev, noise, response }) => ({ freq, ev, noise, response })), equity: facts.equity } }} onClose={() => {}} />);
    expect(title()).toMatch(/^HintRiver/);
    expect(find('.rv-hint-body').textContent).not.toContain('Balanced');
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

  it('praises a good read', () => {
    show(<VerdictPill decision={goodRead()} bb={config.bb} />);
    expect(spoken('.rv-pill')).toBe('River: Good read');
  });
});

it('has words and numbers for every decision, at every level and in both units', async () => {
  const isClean = () => expect(document.body.textContent).not.toMatch(/NaN|undefined|null|Infinity|\[object|[−+]\$?0(?![.\d])/);
  await fc.assert(
    // Every second one against players with a style of their own.
    fc.property(fc.oneof(anyDecision, anyReadDecision), anyLevel, fc.constantFrom('bb' as const, 'money' as const), (facts, level, units) => {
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
