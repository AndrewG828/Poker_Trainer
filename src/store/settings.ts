/** The player's settings: always complete, always valid, stored as soon as they change. */
import type { Level } from '@/coach/types';
import { applyAppearance } from '@/ui/kit/appearance';
import { createStore, derive, shallowEqual, type Store } from './createStore';
import { createSlot, localText, type TextArea } from './storage';
import type { Felt, Settings, Speed } from './types';
import { isFlag, isNumber, isRecord, oneOf, type Guard } from './validate';

export const DEFAULT_SETTINGS: Settings = {
  deck: 'four',
  felt: 'emerald',
  glass: 0.5,
  solid: false,
  speed: 'normal',
  motion: 'system',
  sound: true,
  volume: 0.6,
  haptics: true,
  units: 'bb',
  autoNext: false,
  confirmBig: true,
  livePill: 'off',
  autoReview: 'every',
  level: 'standard',
  exploit: 0.7,
  keyboard: true,
};

/** Gives back a usable value, or null. */
type Reader<T> = (value: unknown) => T | null;

const read =
  <T>(guard: Guard<T>): Reader<T> =>
  (value) =>
    guard(value) ? value : null;
const flag = read(isFlag);
const share: Reader<number> = (value) => (isNumber(value) ? Math.min(1, Math.max(0, value)) : null);

const READERS: { readonly [K in keyof Settings]: Reader<Settings[K]> } = {
  deck: read(oneOf<Settings['deck']>({ four: true, two: true })),
  felt: read(oneOf<Felt>({ emerald: true, midnight: true, graphite: true, bordeaux: true })),
  glass: share,
  solid: flag,
  speed: read(oneOf<Speed>({ relaxed: true, normal: true, fast: true, turbo: true })),
  motion: read(oneOf<Settings['motion']>({ system: true, reduced: true, full: true })),
  sound: flag,
  volume: share,
  haptics: flag,
  units: read(oneOf<Settings['units']>({ bb: true, money: true })),
  autoNext: flag,
  confirmBig: flag,
  livePill: read(oneOf<Settings['livePill']>({ off: true, mistakes: true, every: true })),
  autoReview: read(oneOf<Settings['autoReview']>({ off: true, mistakes: true, every: true })),
  level: read(oneOf<Level>({ beginner: true, standard: true, expert: true })),
  exploit: share,
  keyboard: flag,
};

/** Fills gaps with defaults, pulls numbers into range and drops everything unknown. */
export function sanitizeSettings(value: unknown): Settings {
  const given = isRecord(value) ? value : {};
  const keys = Object.keys(READERS) as (keyof Settings)[];
  return Object.fromEntries(keys.map((key) => [key, READERS[key](given[key]) ?? DEFAULT_SETTINGS[key]])) as unknown as Settings;
}

export function createSettings(text: TextArea): Store<Settings> {
  const slot = createSlot(text, { key: 'settings', version: 1, parse: sanitizeSettings });
  const store = createStore(slot.read() ?? DEFAULT_SETTINGS);

  const set = (next: Settings) => {
    const clean = sanitizeSettings(next);
    if (shallowEqual(clean, store.get())) return;
    slot.write(clean);
    store.set(clean);
  };

  slot.watch(() => store.set(slot.read() ?? store.get()));
  return { ...store, set, update: (change) => set(change(store.get())) };
}

export const settings: Store<Settings> = createSettings(localText);

/** `changeSettings({ felt: 'midnight' })` */
export const changeSettings = (changes: Partial<Settings>): void => settings.update((current) => ({ ...current, ...changes }));

const appearance = derive(
  settings,
  ({ glass, solid, motion, felt, deck }) => ({ glass, solid, motion, felt, deck }),
  shallowEqual,
);

/** Writes the settings that are pure styling to the root element, now and after every change. Returns the function that stops it. */
export function applySettings(root: HTMLElement): () => void {
  const apply = () => applyAppearance(appearance.get(), root);
  apply();
  return appearance.subscribe(apply);
}
