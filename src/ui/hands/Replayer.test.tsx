// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sampleRecord } from '@/store/testing';
import { Replayer } from './Replayer';

vi.mock('@/game/app', () => ({ session: { get: () => ({ hand: null, phase: 'idle' }), subscribe: () => () => {} }, brain: {} }));
vi.mock('@/ui/table/Felt', () => ({ Felt: () => null }));

let root: Root;
let scroller: HTMLElement;
let isSplit: boolean;

beforeEach(() => {
  isSplit = false;
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: isSplit && query.includes('1000px'), addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  document.body.innerHTML = '<div id="root" data-scroller=""></div>';
  scroller = document.body.firstElementChild as HTMLElement;
  scroller.scrollTo = ((to: ScrollToOptions) => void (scroller.scrollTop = to.top ?? 0)) as typeof scroller.scrollTo;
  root = createRoot(scroller);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

function scrollAfterFocus(within: string): number {
  act(() =>
    root.render(
      <Replayer record={sampleRecord(1)} start={null}>
        <button type="button">Copy</button>
      </Replayer>,
    ),
  );
  scroller.scrollTop = 90;
  act(() => scroller.querySelector<HTMLElement>(`${within} button`)?.focus());
  expect(document.activeElement?.closest(within)).not.toBeNull();
  return scroller.scrollTop;
}

it('comes out from under the review when the keyboard reaches its controls', () => {
  expect(scrollAfterFocus('.hr-stage')).toBe(0);
});

it('leaves the review where it is while the keyboard is in it', () => {
  expect(scrollAfterFocus('.hr-review')).toBe(90);
});

it('leaves the review where it is when nothing is covered', () => {
  isSplit = true;
  expect(scrollAfterFocus('.hr-stage')).toBe(90);
});
