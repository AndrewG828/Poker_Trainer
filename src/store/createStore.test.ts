// @vitest-environment jsdom
import { act, createElement, startTransition, StrictMode, useLayoutEffect, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore, derive, shallowEqual, useStore, type Readable } from './createStore';

describe('createStore', () => {
  it('reads, replaces and updates its value', () => {
    const store = createStore(1);
    expect(store.get()).toBe(1);
    store.set(2);
    store.update((n) => n * 10);
    expect(store.get()).toBe(20);
  });

  it('tells listeners only about real changes', () => {
    const store = createStore({ n: 1 });
    const listener = vi.fn();
    store.subscribe(listener);
    store.set(store.get());
    store.update((s) => s);
    expect(listener).not.toHaveBeenCalled();
    store.set({ n: 1 });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps two subscriptions of the same function apart', () => {
    const store = createStore(0);
    const listener = vi.fn();
    const stopFirst = store.subscribe(listener);
    store.subscribe(listener);
    stopFirst();
    stopFirst();
    store.set(1);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('survives listeners that leave or join during a change', () => {
    const store = createStore(0);
    const calls: string[] = [];
    store.subscribe(() => {
      calls.push('first');
      stopSecond();
      if (store.get() === 1) store.subscribe(() => calls.push('late'));
    });
    const stopSecond = store.subscribe(() => calls.push('second'));
    store.set(1);
    expect(calls).toEqual(['first']);
    store.set(2);
    expect(calls).toEqual(['first', 'first', 'late']);
  });

  it('shows the newest value to every listener when one of them changes it again', () => {
    const store = createStore(0);
    const seen: number[] = [];
    store.subscribe(() => {
      if (store.get() === 1) store.set(2);
    });
    store.subscribe(() => seen.push(store.get()));
    store.set(1);
    expect(seen).toEqual([2, 2]);
  });
});

describe('shallowEqual', () => {
  it('compares one level', () => {
    const inner = {};
    expect(shallowEqual({ a: 1, inner }, { a: 1, inner })).toBe(true);
    expect(shallowEqual({ a: 1, inner }, { a: 1, inner: {} })).toBe(false);
    expect(shallowEqual({ a: 1 }, { a: 1, b: undefined } as { a: number })).toBe(false);
    expect(shallowEqual({ a: undefined } as object, { b: undefined } as object)).toBe(false);
    expect(shallowEqual([1, 2], [1, 2])).toBe(true);
    expect(shallowEqual([1, 2], [2, 1])).toBe(false);
    expect(shallowEqual<unknown>([], {})).toBe(false);
    expect(shallowEqual<unknown>(null, {})).toBe(false);
    expect(shallowEqual(NaN, NaN)).toBe(true);
  });
});

describe('derive', () => {
  it('keeps the reference and stays silent while the result is equal', () => {
    const store = createStore({ balance: 5, other: 1 });
    const view = derive(store, (s) => ({ balance: s.balance }), shallowEqual);
    const listener = vi.fn();
    const stop = view.subscribe(listener);
    const before = view.get();
    store.update((s) => ({ ...s, other: 2 }));
    expect(view.get()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
    store.update((s) => ({ ...s, balance: 6 }));
    expect(view.get()).toEqual({ balance: 6 });
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    store.update((s) => ({ ...s, balance: 7 }));
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('useStore', () => {
  let root: Root;
  let host: HTMLElement;
  const consoleError = vi.spyOn(console, 'error');

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    consoleError.mockClear();
    host = document.createElement('div');
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    // React reports unstable snapshots and render loops through console.error.
    expect(consoleError).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  const render = (node: ReactNode) => act(() => root.render(createElement(StrictMode, null, node)));

  it('follows the store and stops when the component is gone', () => {
    let subscribers = 0;
    const inner = createStore(1);
    const store: Readable<number> = {
      get: inner.get,
      subscribe(listener) {
        subscribers++;
        const stop = inner.subscribe(listener);
        return () => {
          subscribers--;
          stop();
        };
      },
    };
    const View = () => String(useStore(store));
    render(createElement(View));
    expect(host.textContent).toBe('1');
    expect(subscribers).toBe(1);
    act(() => inner.set(2));
    expect(host.textContent).toBe('2');
    render(null);
    expect(subscribers).toBe(0);
  });

  it('accepts inline selectors that build a new object every time', () => {
    const store = createStore({ a: 1, b: 1 });
    let renders = 0;
    const View = () => {
      renders++;
      const { sum } = useStore(store, (s) => ({ sum: s.a + s.b }));
      return String(sum);
    };
    render(createElement(View));
    expect(host.textContent).toBe('2');
    act(() => store.set({ a: 2, b: 5 }));
    expect(host.textContent).toBe('7');
    expect(renders).toBeLessThanOrEqual(8);
  });

  it('skips renders when isEqual says nothing changed, and keeps the reference across renders', () => {
    const store = createStore({ a: 1, noise: 0 });
    const seen = new Set<object>();
    let renders = 0;
    const View = ({ tag }: { tag: string }) => {
      renders++;
      const picked = useStore(store, (s) => ({ a: s.a }), shallowEqual);
      seen.add(picked);
      return tag + picked.a;
    };
    render(createElement(View, { tag: 'x' }));
    const first = renders;
    act(() => store.update((s) => ({ ...s, noise: 1 })));
    expect(renders).toBe(first);
    render(createElement(View, { tag: 'y' }));
    expect(host.textContent).toBe('y1');
    // Strict mode renders the first time twice; after that the object must stay the same.
    const known = seen.size;
    act(() => store.update((s) => ({ ...s, noise: 2 })));
    render(createElement(View, { tag: 'z' }));
    expect(seen.size).toBe(known);
  });

  it('uses the newest selector and the newest store', () => {
    const one = createStore({ a: 'a1', b: 'b1' });
    const two = createStore({ a: 'a2', b: 'b2' });
    const View = ({ store, field }: { store: typeof one; field: 'a' | 'b' }) => useStore(store, (s) => s[field]);
    render(createElement(View, { store: one, field: 'a' }));
    expect(host.textContent).toBe('a1');
    render(createElement(View, { store: one, field: 'b' }));
    expect(host.textContent).toBe('b1');
    render(createElement(View, { store: two, field: 'b' }));
    expect(host.textContent).toBe('b2');
    act(() => one.set({ a: 'x', b: 'x' }));
    expect(host.textContent).toBe('b2');
    act(() => two.set({ a: 'x', b: 'new' }));
    expect(host.textContent).toBe('new');
  });

  it('works with objects whose methods need `this`', () => {
    class Counter {
      private readonly inner = createStore(3);
      get() {
        return this.inner.get();
      }
      subscribe(listener: () => void) {
        return this.inner.subscribe(listener);
      }
      add() {
        this.inner.update((n) => n + 1);
      }
    }
    const counter = new Counter();
    const View = () => String(useStore(counter));
    render(createElement(View));
    act(() => counter.add());
    expect(host.textContent).toBe('4');
  });

  it('does not miss a change made between render and subscription', () => {
    const store = createStore(0);
    const Child = () => {
      // Layout effects run before the subscription is set up.
      useLayoutEffect(() => store.set(1), []);
      return String(useStore(store));
    };
    render(createElement(Child));
    expect(host.textContent).toBe('1');
  });

  it('never shows two states at once, also when the store changes in the middle of a slow render', async () => {
    // Without `act` React renders in small slices, as it does in the app.
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
    const store = createStore(0);
    const Reader = () => {
      const { n } = useStore(store, (value) => ({ n: value }));
      const end = performance.now() + 1;
      while (performance.now() < end);
      return createElement('i', null, n);
    };
    const shown = () => new Set([...host.querySelectorAll('i')].map((reader) => reader.textContent));
    const List = ({ page }: { page: number }) => Array.from({ length: 30 }, (_, i) => createElement(Reader, { key: `${page}-${i}` }));
    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    let mixed = 0;
    const observer = new MutationObserver(() => {
      if (shown().size > 1) mixed++;
    });
    observer.observe(host, { subtree: true, childList: true, characterData: true });
    for (let page = 1; page <= 10; page++) {
      startTransition(() => root.render(createElement(List, { page })));
      await pause(12);
      store.set(page);
      await pause(4);
    }
    await vi.waitFor(() => expect([...shown()]).toEqual(['10']));
    expect(mixed).toBe(0);
    observer.disconnect();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  });

  it('renders on the server', () => {
    const store = createStore({ a: 4 });
    const View = () => String(useStore(store, (s) => ({ v: s.a })).v);
    expect(renderToString(createElement(View))).toBe('4');
  });
});
