import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Ref, RefCallback } from 'react';
import { attachGlass } from './glassEffects';
import type { GlassOptions } from './glassEffects';
import { prefersStill } from './motion';

/** The layout changes once, at 760px: tab bar to the top, sheets become panels. */
export const WIDE = '(min-width: 760px)';

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const list = matchMedia(query);
      list.addEventListener('change', notify);
      return () => list.removeEventListener('change', notify);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches, () => false);
}

export const useWide = (): boolean => useMediaQuery(WIDE);

function subscribeStill(notify: () => void): () => void {
  const list = matchMedia('(prefers-reduced-motion: reduce)');
  const setting = new MutationObserver(notify);
  setting.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
  list.addEventListener('change', notify);
  return () => {
    setting.disconnect();
    list.removeEventListener('change', notify);
  };
}

/** True when movement should be replaced by a short cross-fade: the app's setting first, then the system's. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeStill, prefersStill, () => false);
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Content box of an element in whole px. 0×0 until it is measured, which happens before the first paint. */
export function useElementSize<T extends Element>(): [RefCallback<T>, Size] {
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const ref = useCallback((el: T | null) => {
    if (!el) return;
    const update = (width: number, height: number) => {
      const next = { width: Math.round(width), height: Math.round(height) };
      setSize((old) => (old.width === next.width && old.height === next.height ? old : next));
    };
    // clientWidth ignores transforms, so a sheet that is still sliding in measures correctly.
    const style = getComputedStyle(el);
    update(
      el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
      el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
    );
    const ro = new ResizeObserver(([entry]) => entry && update(entry.contentRect.width, entry.contentRect.height));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

/** One ref callback out of two, stable as long as both are. Honours React 19 cleanup functions. */
export function useMergedRef<T>(a: Ref<T> | undefined, b: Ref<T> | undefined): RefCallback<T> {
  return useCallback(
    (node: T | null) => {
      const undo = [a, b].map((ref) => {
        if (typeof ref === 'function') {
          const cleanup = ref(node);
          return typeof cleanup === 'function' ? cleanup : () => ref(null);
        }
        if (ref) ref.current = node;
        return () => {
          if (ref) ref.current = null;
        };
      });
      return () => undo.forEach((f) => f());
    },
    [a, b],
  );
}

/** Ref callback that turns an element with the class "lg" into working glass. */
export function useGlass<T extends HTMLElement>({ interactive = false, lens = true }: GlassOptions = {}): RefCallback<T> {
  return useCallback((el: T | null) => (el ? attachGlass(el, { interactive, lens }) : undefined), [interactive, lens]);
}

/** The latest value for event handlers that must not be re-attached when it changes. */
export function useLatest<T>(value: T): { readonly current: T } {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

/** Nobody reads a question faster than this. What comes sooner is the second half of a double tap. */
const READ_MS = 500;

/**
 * For a question that appears where the finger just was, and whose answer cannot be taken back.
 * Tells whether it has been on screen long enough for a tap to be an answer.
 */
export function useReadTime(): () => boolean {
  const since = useRef(Infinity);
  useEffect(() => {
    since.current = performance.now();
  }, []);
  return () => performance.now() - since.current >= READ_MS;
}

/**
 * Keeps `true` for `ms` after `open` turned false, so an exit animation can play before unmounting. On a busy phone
 * its first frame comes late: given the element that leaves, it waits until nothing moves there any more.
 */
export function useLinger(open: boolean, ms: number, leaving?: { readonly current: Element | null }): boolean {
  const [lingering, setLingering] = useState(open);
  useLayoutEffect(() => {
    if (open) {
      setLingering(true);
      return;
    }
    let current = true;
    const end = () => current && setLingering(false);
    const timer = setTimeout(() => {
      const moving = leaving?.current?.getAnimations?.() ?? []; // jsdom has none
      if (moving.length > 0) void Promise.allSettled(moving.map((animation) => animation.finished)).then(end);
      else end();
    }, ms);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [open, ms, leaving]);
  return open || lingering;
}
