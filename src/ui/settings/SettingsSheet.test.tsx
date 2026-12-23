// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { changeSettings, DEFAULT_SETTINGS, settings } from '@/store/settings';
import type { Settings } from '@/store/types';
import SettingsSheet from './SettingsSheet';

vi.mock('@/game/app', () => ({ session: { leave: () => {} }, brain: { importMemory: () => Promise.resolve() } }));
vi.mock('@/game/sound', () => ({ sound: { unlock: () => {}, play: () => {} } }));

let root: Root;
const onClose = vi.fn();

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // A laptop with a touch screen: it has everything there is to set.
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('pointer'), addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.animate = () => ({}) as Animation;
  Element.prototype.scrollTo = () => {};
  onClose.mockReset();
  changeSettings(DEFAULT_SETTINGS);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.body.firstElementChild as HTMLElement);
  await act(async () => root.render(<SettingsSheet open onClose={onClose} />));
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

/** What a screen reader says for it. */
function nameOf(el: HTMLElement): string {
  const label = el.getAttribute('aria-label');
  if (label) return label;
  const text = (el.closest('label') ?? el).cloneNode(true) as HTMLElement;
  for (const hidden of text.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return (text.textContent ?? '').trim();
}
const find = (selector: string, name: string | RegExp, inside: ParentNode = document) => {
  const found = [...inside.querySelectorAll<HTMLElement>(selector)].find((el) => (typeof name === 'string' ? nameOf(el) === name : name.test(nameOf(el))));
  if (!found) throw new Error(`No ${selector} called ${name}`);
  return found;
};
const click = (el: HTMLElement) => act(async () => el.click());
const key = (el: Element, name: string) => act(async () => void el.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })));

const CHOICES: readonly (readonly [keyof Settings, string, Readonly<Record<string, unknown>>])[] = [
  ['felt', 'Felt', { Midnight: 'midnight', Graphite: 'graphite', Bordeaux: 'bordeaux', Emerald: 'emerald' }],
  ['deck', 'Cards', { 'Two colours': 'two', 'Four colours': 'four' }],
  ['units', 'Amounts', { Dollars: 'money', 'Big blinds': 'bb' }],
  ['speed', 'Speed', { Relaxed: 'relaxed', Fast: 'fast', Turbo: 'turbo', Normal: 'normal' }],
  ['level', 'Level', { Beginner: 'beginner', Expert: 'expert', Standard: 'standard' }],
  ['autoReview', 'Review opens by itself', { Never: 'off', Mistakes: 'mistakes', 'Every hand': 'every' }],
  ['livePill', 'Verdict while you play', { Mistakes: 'mistakes', 'Every play': 'every', Off: 'off' }],
  ['motion', 'Motion', { Reduced: 'reduced', Full: 'full', System: 'system' }],
];

it.each(CHOICES)('sets %s and nothing else', async (name, group, options) => {
  for (const [label, value] of Object.entries(options)) {
    await click(find('[role="radio"], input[type="radio"]', label, find('[role="radiogroup"]', group)));
    expect(settings.get()).toEqual({ ...DEFAULT_SETTINGS, [name]: value });
  }
});

it.each([
  ['confirmBig', /^Confirm big bets/],
  ['autoNext', /^Deal the next hand/],
  ['sound', /^Table sounds/],
  ['haptics', /^Vibration/],
  ['solid', /^Solid surfaces/],
  ['keyboard', /^Play with the keyboard/],
] as const)('switches %s and nothing else', async (name, label) => {
  await click(find('[role="switch"]', label));
  expect(settings.get()).toEqual({ ...DEFAULT_SETTINGS, [name]: !DEFAULT_SETTINGS[name] });
  await click(find('[role="switch"]', label));
  expect(settings.get()).toEqual(DEFAULT_SETTINGS);
});

it.each([
  ['volume', /^Volume/],
  ['glass', /^Liquid Glass/],
  ['exploit', /^Bots use your habits/],
] as const)('slides %s and nothing else', async (name, label) => {
  await key(find('[role="slider"]', label), 'Home');
  expect(settings.get()).toEqual({ ...DEFAULT_SETTINGS, [name]: 0 });
  await key(find('[role="slider"]', label), 'End');
  expect(settings.get()).toEqual({ ...DEFAULT_SETTINGS, [name]: 1 });
});

it('puts the help on top, and Escape closes one after the other', async () => {
  /** The help is loaded only now, which can take a while on a busy machine. */
  const sheets = (titles: readonly string[]) =>
    vi.waitFor(async () => {
      await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
      expect([...document.querySelectorAll('[role="dialog"]')].map((el) => el.querySelector('h2')?.textContent)).toEqual(titles);
    }, { timeout: 15_000 });
  await click(find('button', /^How it works/));
  await sheets(['Settings', 'How it works']);
  await key(document.activeElement ?? document.body, 'Escape');
  expect(onClose).not.toHaveBeenCalled();
  await sheets(['Settings']);
  await key(document.activeElement ?? document.body, 'Escape');
  expect(onClose).toHaveBeenCalledTimes(1);
}, 20_000);
