import { useSyncExternalStore } from 'react';

export const isCovered = (): boolean => document.getElementById('root')?.inert === true;

function watch(notify: () => void): () => void {
  const app = document.getElementById('root');
  if (!app) return () => {};
  const observer = new MutationObserver(notify);
  observer.observe(app, { attributeFilter: ['inert'] });
  return () => observer.disconnect();
}

/** Whether a sheet lies over the table, be it one of the table or the settings. */
export const useCovered = (): boolean => useSyncExternalStore(watch, isCovered);
