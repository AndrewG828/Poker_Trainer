/* router.ts : hash routes with plain names. '#hands/42' is { screen: 'hands', id: '42', query: {} }. */
import { useSyncExternalStore } from 'react';

export const SCREENS = ['play', 'hands', 'ranges', 'progress', 'table', 'friends', 'kit'] as const;
export type ScreenName = (typeof SCREENS)[number];

export interface Route {
  readonly screen: ScreenName;
  /** The part after the slash: '#hands/42' → '42'. */
  readonly id: string | null;
  /** '#ranges?players=6&depth=100' → { players: '6', depth: '100' }. */
  readonly query: Readonly<Record<string, string>>;
}

export type RouteInput = ScreenName | { readonly screen: ScreenName; readonly id?: string | null; readonly query?: Readonly<Record<string, string>> };

const HOME: Route = { screen: 'play', id: null, query: {} };

/** The kit gallery is a tool for development and not part of the shipped app. */
const exists = (screen: ScreenName): boolean => import.meta.env.DEV || screen !== 'kit';

/** Reads a location hash. Anything unknown leads home. */
export function parseRoute(hash: string): Route {
  const [path = '', search = ''] = hash.replace(/^#\/?/, '').split(/\?(.*)/s);
  const [name, ...rest] = path.split('/');
  const screen = SCREENS.find((s) => s === name);
  if (!screen || !exists(screen)) return HOME;
  const id = rest.join('/');
  return { screen, id: id ? decode(id) : null, query: Object.fromEntries(new URLSearchParams(search)) };
}

/** The hash for a route, for links: `<a href={routeHref('ranges')}>`. */
export function routeHref(to: RouteInput): string {
  const { screen, id = null, query = {} } = typeof to === 'string' ? { screen: to } : to;
  const search = new URLSearchParams(query).toString();
  return `#${screen}${id === null || id === '' ? '' : `/${encodeURIComponent(id)}`}${search && `?${search}`}`;
}

/** Goes to a screen. `replace` leaves no entry in the history. */
export function navigate(to: RouteInput, { replace = false }: { replace?: boolean } = {}): void {
  const href = routeHref(to);
  if (href === location.hash) return;
  if (!replace) {
    location.hash = href;
    return;
  }
  history.replaceState({ depth }, '', href); // unlike location.replace this keeps the depth, but it fires no event
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/** Goes one step back inside the app, or to `fallback` when the app was opened on this very screen. */
export function goBack(fallback: RouteInput): void {
  if (depth > 0) history.back();
  else navigate(fallback, { replace: true });
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, current, () => HOME);
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

let cached: { hash: string; route: Route } | null = null;
function current(): Route {
  const { hash } = location;
  if (cached?.hash !== hash) cached = { hash, route: parseRoute(hash) };
  return cached!.route;
}

/* How many steps back stay inside the app. The number travels in history.state, so it survives reloads and
   the browser's own back and forward buttons. */
let depth = 0;
function trackDepth(): void {
  const stored = (history.state as { depth?: number } | null)?.depth;
  if (typeof stored === 'number') depth = stored;
  else history.replaceState({ depth: ++depth }, '');
}

if (typeof window !== 'undefined') {
  const stored = (history.state as { depth?: number } | null)?.depth;
  if (typeof stored === 'number') depth = stored;
  else history.replaceState({ depth: 0 }, '');
  window.addEventListener('hashchange', trackDepth);
}

function subscribe(notify: () => void): () => void {
  window.addEventListener('hashchange', notify);
  return () => window.removeEventListener('hashchange', notify);
}
