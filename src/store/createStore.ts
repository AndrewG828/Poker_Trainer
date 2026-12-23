import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';

/** The reading half of a store. Everything of this shape works with `useStore`, the table session included. */
export interface Readable<T> {
  get(): T;
  /** Calls `listener` after every change. Returns the function that stops it. */
  subscribe(listener: () => void): () => void;
}

export interface Store<T> extends Readable<T> {
  set(next: T): void;
  update(change: (current: T) => T): void;
}

export type Equality<T> = (a: T, b: T) => boolean;

export function createStore<T>(initial: T): Store<T> {
  let state = initial;
  // Entries are wrapped so that the same function can be subscribed twice and removed once.
  const entries = new Set<{ readonly listener: () => void }>();

  const set = (next: T) => {
    if (Object.is(next, state)) return;
    state = next;
    for (const entry of [...entries]) if (entries.has(entry)) entry.listener();
  };

  return {
    get: () => state,
    set,
    update: (change) => set(change(state)),
    subscribe(listener) {
      const entry = { listener };
      entries.add(entry);
      return () => {
        entries.delete(entry);
      };
    },
  };
}

/** True when both have the same keys (or length) with identical values, one level deep. */
export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a) as (keyof typeof a)[];
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && Object.is(a[key], b[key]));
}

interface Selected<S> {
  readonly value: S;
}

/** The same state, or an equal result, always gives the same reference. Without this a selector that builds a new object would re-render for ever. */
function memoized<T, S>(
  store: Readable<T>,
  selector: (state: T) => S,
  isEqual: Equality<S>,
  previous: () => Selected<S> | null,
): () => S {
  let memo: (Selected<S> & { readonly state: T }) | null = null;
  return () => {
    const state = store.get();
    if (memo && Object.is(memo.state, state)) return memo.value;
    const next = selector(state);
    const before = memo ?? previous();
    const value = before && isEqual(before.value, next) ? before.value : next;
    memo = { state, value };
    return value;
  };
}

/** A read-only store computed from another one. Its listeners only hear about results that differ. */
export function derive<T, S>(
  source: Readable<T>,
  selector: (state: T) => S,
  isEqual: Equality<S> = Object.is,
): Readable<S> {
  const get = memoized(source, selector, isEqual, () => null);
  return {
    get,
    subscribe(listener) {
      let heard = get();
      return source.subscribe(() => {
        const next = get();
        if (Object.is(next, heard)) return;
        heard = next;
        listener();
      });
    },
  };
}

const identity = <T>(state: T) => state;

/**
 * Reads a store in a component. Selectors may be written inline and may return
 * new objects; pass `shallowEqual` to skip renders when their content is the same.
 */
export function useStore<T>(store: Readable<T>): T;
export function useStore<T, S>(store: Readable<T>, selector: (state: T) => S, isEqual?: Equality<S>): S;
export function useStore<T, S>(
  store: Readable<T>,
  selector: (state: T) => S = identity as (state: T) => S,
  isEqual: Equality<S> = Object.is,
): S {
  const shown = useRef<Selected<S> | null>(null);
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  const select = useMemo(() => memoized(store, selector, isEqual, () => shown.current), [store, selector, isEqual]);
  const value = useSyncExternalStore(subscribe, select, select);
  useEffect(() => {
    shown.current = { value };
  }, [value]);
  return value;
}
