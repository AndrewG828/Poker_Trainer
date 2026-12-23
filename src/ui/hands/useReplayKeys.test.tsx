// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { changeSettings, DEFAULT_SETTINGS } from '@/store/settings';
import { useReplayKeys } from './useReplayKeys';

let root: Root;
const heard: string[] = [];

function Page() {
  useReplayKeys({
    step: (direction) => heard.push(`step ${direction}`),
    stepDecision: (direction) => heard.push(`decision ${direction}`),
    toggle: () => heard.push('toggle'),
    start: () => heard.push('start'),
    end: () => heard.push('end'),
  });
  return null;
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  changeSettings(DEFAULT_SETTINGS);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.body.firstElementChild as HTMLElement);
  act(() => root.render(<Page />));
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

/** What a press does. The browser gets it when it means nothing here, and scrolls the page for example. */
function press(key: string, init: KeyboardEventInit = {}): readonly string[] {
  heard.length = 0;
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  act(() => document.body.dispatchEvent(e));
  return e.defaultPrevented ? [...heard] : [...heard, 'browser'];
}

it('moves through the hand', () => {
  expect(press('ArrowRight')).toEqual(['step 1']);
  expect(press('ArrowLeft')).toEqual(['step -1']);
  expect(press('ArrowRight', { shiftKey: true })).toEqual(['decision 1']);
  expect(press('ArrowLeft', { shiftKey: true })).toEqual(['decision -1']);
  expect(press('Home')).toEqual(['start']);
  expect(press('End')).toEqual(['end']);
  expect(press(' ')).toEqual(['toggle']);
});

it('a held arrow goes on, a held space bar neither starts and stops nor scrolls the page', () => {
  expect(press('ArrowRight', { repeat: true })).toEqual(['step 1']);
  expect(press(' ', { repeat: true })).toEqual([]);
});

it('leaves the rest to the browser', () => {
  expect(press('ArrowDown')).toEqual(['browser']);
  for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) expect(press('ArrowLeft', { [modifier]: true })).toEqual(['browser']);
  act(() => changeSettings({ keyboard: false }));
  expect(press('ArrowRight')).toEqual(['browser']);
});
