// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { localText } from '@/store/storage';
import { FakeStorage } from '@/store/testing';
import { warnIfNotKept } from './warnIfNotKept';

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('@/ui/kit', async () => ({ ...(await import('@/ui/kit/router')), toast }));

const storage = new FakeStorage();
const openSettings = vi.fn();
let stop = () => {};

const store = (isFull: boolean) => {
  storage.capacity = isFull ? 0 : Infinity;
  localText.write('lobby', '{}');
};
const look = (state: DocumentVisibilityState) => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => {
  vi.stubGlobal('localStorage', storage);
  toast.mockClear();
  look('visible');
  store(false);
});
afterEach(() => {
  stop();
  vi.unstubAllGlobals();
});

it('says once that nothing can be stored any more, and leads to the backup', () => {
  stop = warnIfNotKept(openSettings);
  expect(toast).not.toHaveBeenCalled();
  for (const isFull of [true, false, true, true]) store(isFull);
  expect(toast).toHaveBeenCalledTimes(1);
  const [words, { action }] = toast.mock.lastCall!;
  expect(words).toContain('not storing what you play');
  action.onPress();
  expect(openSettings).toHaveBeenCalledTimes(1);
});

it('says it at the start when that is how the browser is', () => {
  store(true);
  stop = warnIfNotKept(openSettings);
  expect(toast).toHaveBeenCalledTimes(1);
});

it('waits for somebody who can read it', () => {
  stop = warnIfNotKept(openSettings);
  look('hidden');
  store(true);
  expect(toast).not.toHaveBeenCalled();
  look('visible');
  expect(toast).toHaveBeenCalledTimes(1);
});
