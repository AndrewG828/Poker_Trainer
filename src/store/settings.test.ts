// @vitest-environment jsdom
import * as fc from 'fast-check';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applySettings, changeSettings, createSettings, DEFAULT_SETTINGS, sanitizeSettings, settings } from './settings';
import { createTextArea } from './storage';
import { FakeStorage } from './testing';
import type { Settings } from './types';

const KEY = 'poker-trainer.settings';

describe('sanitizeSettings', () => {
  it('fills an empty or damaged object with defaults', () => {
    for (const value of [undefined, null, 5, 'x', [], {}, { felt: 'pink', volume: 'loud', sound: 'yes', speed: 'constructor' }]) {
      expect(sanitizeSettings(value)).toEqual(DEFAULT_SETTINGS);
    }
  });

  it('keeps what is valid, pulls numbers into range and drops the unknown', () => {
    expect(sanitizeSettings({ felt: 'graphite', volume: 7, glass: -1, exploit: NaN, autoNext: true, theme: 'x' })).toEqual({
      ...DEFAULT_SETTINGS,
      felt: 'graphite',
      volume: 1,
      glass: 0,
      autoNext: true,
    });
  });

  it('gives a complete, valid result for anything, and leaves valid settings alone', async () => {
    await fc.assert(
      fc.property(fc.anything(), (value) => {
        const clean = sanitizeSettings(value);
        expect(Object.keys(clean).sort()).toEqual(Object.keys(DEFAULT_SETTINGS).sort());
        expect(sanitizeSettings(clean)).toEqual(clean);
        for (const key of ['volume', 'glass', 'exploit'] as const) expect(clean[key] >= 0 && clean[key] <= 1).toBe(true);
      }),
    );
  });
});

describe('settings store', () => {
  let storage: FakeStorage;
  const open = () => createSettings(createTextArea(() => storage));
  beforeEach(() => {
    storage = new FakeStorage();
  });

  it('starts with the defaults and does not write them', () => {
    expect(open().get()).toEqual(DEFAULT_SETTINGS);
    expect(storage.writes).toBe(0);
  });

  it('remembers changes', () => {
    const store = open();
    const listener = vi.fn();
    store.subscribe(listener);
    store.update((s) => ({ ...s, felt: 'bordeaux', volume: 0.25 }));
    store.set({ ...store.get() });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(storage.writes).toBe(1);
    expect(open().get()).toEqual({ ...DEFAULT_SETTINGS, felt: 'bordeaux', volume: 0.25 });
  });

  it('never stores nonsense', () => {
    const store = open();
    store.update((s) => ({ ...s, volume: 3, level: 'guru' }) as unknown as Settings);
    expect(store.get()).toEqual({ ...DEFAULT_SETTINGS, volume: 1 });
  });

  it('survives damaged storage', () => {
    storage.items.set(KEY, '{"v":1,"data":');
    expect(open().get()).toEqual(DEFAULT_SETTINGS);
    storage.items.set(KEY, '{"v":1,"data":{"felt":"midnight"}}');
    expect(open().get()).toEqual({ ...DEFAULT_SETTINGS, felt: 'midnight' });
  });

  it('follows other tabs, but not when they clear everything', () => {
    const store = open();
    storage.items.set(KEY, JSON.stringify({ v: 1, data: { felt: 'midnight' } }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'something.else' }));
    expect(store.get().felt).toBe('emerald');
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    expect(store.get().felt).toBe('midnight');
    storage.items.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(store.get().felt).toBe('midnight');
  });

  it('catches up when it wakes from the back/forward cache, before it can undo what another tab has changed', () => {
    const store = open();
    storage.items.set(KEY, JSON.stringify({ v: 1, data: { felt: 'midnight', sound: false } }));
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(store.get().felt).toBe('emerald');
    visibility.mockRestore();
    // Safari sends no storage event for this.
    document.dispatchEvent(new Event('visibilitychange'));
    expect(store.get()).toEqual({ ...DEFAULT_SETTINGS, felt: 'midnight', sound: false });
    store.update((s) => ({ ...s, volume: 0.1 }));
    expect(open().get()).toEqual({ ...DEFAULT_SETTINGS, felt: 'midnight', sound: false, volume: 0.1 });
  });

  it('stops listening', () => {
    const area = createTextArea(() => storage);
    const listener = vi.fn();
    const stop = area.watch('settings', listener);
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    document.dispatchEvent(new Event('visibilitychange'));
    // Another tab has cleared everything.
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(listener).toHaveBeenCalledTimes(3);
    stop();
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(listener).toHaveBeenCalledTimes(3);
  });
});

describe('applySettings', () => {
  it('writes the look to the root element and keeps it up to date', () => {
    settings.set(DEFAULT_SETTINGS);
    const root = document.createElement('html');
    const stop = applySettings(root);
    expect(root.dataset).toMatchObject({ felt: 'emerald', deck: 'four', motion: 'system' });
    expect(root.dataset.glass).not.toBe('solid');
    expect(root.style.getPropertyValue('--lg-user')).toBe('0.5');

    changeSettings({ felt: 'graphite', deck: 'two', motion: 'reduced', solid: true, glass: 0.8 });
    expect(root.dataset).toMatchObject({ felt: 'graphite', deck: 'two', motion: 'reduced', glass: 'solid' });
    expect(root.style.getPropertyValue('--lg-user')).toBe('0.8');

    // Nothing is written for settings that have no look.
    const write = vi.spyOn(root.style, 'setProperty');
    changeSettings({ volume: 0.1, sound: false });
    expect(write).not.toHaveBeenCalled();

    stop();
    changeSettings({ felt: 'emerald' });
    expect(root.dataset.felt).toBe('graphite');
  });
});
