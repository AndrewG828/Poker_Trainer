// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Chromium on a slow machine: the lens is possible, frames are run by hand. */
let frame: FrameRequestCallback | null;
let now: number;

function runFrames(count: number, delta: (i: number) => number): void {
  for (let i = 0; i < count && frame; i++) {
    const next = frame;
    frame = null;
    next((now += delta(i)));
  }
}

beforeEach(() => {
  frame = null;
  now = 1000;
  vi.resetModules();
  vi.stubGlobal('CSS', { supports: () => true });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => {
    frame = f;
    return 1;
  });
  Object.defineProperty(navigator, 'userAgentData', { configurable: true, value: { brands: [{ brand: 'Chromium' }] } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'userAgentData');
  document.documentElement.className = '';
  document.body.replaceChildren();
});

const mountGlass = (attachGlass: (el: HTMLElement) => () => void) => {
  const el = document.createElement('div');
  document.body.append(el);
  return attachGlass(el);
};
const hasLens = () => document.documentElement.classList.contains('lg-lens');
const filters = () => document.querySelectorAll('filter').length;

describe('the lens', () => {
  it('comes with the first glass and leaves nothing behind', async () => {
    const { attachGlass } = await import('./glassEffects');
    const undo = Array.from({ length: 5 }, () => mountGlass(attachGlass));
    expect(hasLens()).toBe(true);
    expect(filters()).toBe(5);
    undo.forEach((f) => f());
    expect(filters()).toBe(0);
  });

  it('stays off once the device was too slow for it, also for glass that mounts later', async () => {
    const { attachGlass, governLens } = await import('./glassEffects');
    mountGlass(attachGlass);
    governLens();
    runFrames(200, (i) => (i % 5 ? 16 : 60)); // every fifth frame is late
    expect(hasLens()).toBe(false);
    mountGlass(attachGlass);
    expect(hasLens()).toBe(false);
    expect(filters()).toBe(1);
  });

  it('is not taken away for one slow moment, or for a steady 30 frames per second', async () => {
    const { attachGlass, governLens } = await import('./glassEffects');
    mountGlass(attachGlass);
    governLens();
    runFrames(91, (i) => (i % 5 ? 16 : 60));
    runFrames(180, () => 33);
    expect(hasLens()).toBe(true);
  });
});
