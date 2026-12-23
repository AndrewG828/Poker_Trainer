// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HapticKind } from './haptics';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';

const vibrate = vi.fn((_: VibratePattern) => true);
let touched = true;

function device(userAgent: string, vibrates: boolean) {
  Object.defineProperties(navigator, {
    userAgent: { configurable: true, value: userAgent },
    userActivation: { configurable: true, value: { get hasBeenActive() { return touched; } } },
  });
  if (vibrates) Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
  else Reflect.deleteProperty(navigator, 'vibrate');
}

/** The module and the settings it follows, loaded on the device of the test. */
const load = async () => {
  vi.resetModules();
  const [haptics, { changeSettings }] = await Promise.all([import('./haptics'), import('@/store/settings')]);
  return { ...haptics, changeSettings };
};

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  localStorage.clear();
  vibrate.mockClear();
  touched = true;
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('tick', () => {
  it('vibrates briefly, longer for what counts', async () => {
    device(ANDROID, true);
    const { tick } = await load();
    tick();
    tick('detent');
    tick('confirm');
    tick('warning');
    expect(vibrate.mock.calls.map(([pattern]) => pattern)).toEqual([8, 5, 15, [15, 70, 15]]);
  });

  it('respects the setting', async () => {
    device(ANDROID, true);
    const { tick, changeSettings } = await load();
    changeSettings({ haptics: false });
    tick();
    expect(vibrate).not.toHaveBeenCalled();
    changeSettings({ haptics: true });
    tick();
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('waits for the first touch, and does nothing where there is no motor', async () => {
    device(ANDROID, true);
    const { tick } = await load();
    touched = false;
    tick();
    expect(vibrate).not.toHaveBeenCalled();
    device(IPHONE, false);
    touched = true;
    expect(() => tick()).not.toThrow();
  });
});

describe('useHapticTap', () => {
  /** A button as the app would write it. */
  async function button(kind?: HapticKind) {
    const { useHapticTap, changeSettings } = await load();
    const onClick = vi.fn();
    const Button = ({ text, off = false }: { readonly text: string; readonly off?: boolean }) =>
      createElement('button', { ref: useHapticTap(kind), onClick, 'aria-disabled': off }, createElement('span', null, text));
    const render = (text: string, off?: boolean) => act(() => root.render(createElement(Button, { text, off })));
    render('Fold');
    const element = host.querySelector('button')!;
    return { element, onClick, render, change: (haptics: boolean) => act(() => changeSettings({ haptics })) };
  }

  it('vibrates on a tap, once, with the wanted strength', async () => {
    device(ANDROID, true);
    const { element, onClick, render, change } = await button('confirm');
    element.click();
    render('Call');
    element.click();
    expect(vibrate.mock.calls).toEqual([[15], [15]]);
    expect(onClick).toHaveBeenCalledTimes(2);
    // Nothing for a button that cannot be used.
    render('Call', true);
    element.click();
    expect(vibrate).toHaveBeenCalledTimes(2);
    render('Call', false);
    change(false);
    element.click();
    expect(vibrate).toHaveBeenCalledTimes(2);
    change(true);
    element.click();
    expect(vibrate).toHaveBeenCalledTimes(3);
    act(() => root.render(null));
    element.click();
    expect(vibrate).toHaveBeenCalledTimes(3);
  });

  it('puts a native switch under the finger on an iPhone, and only one click reaches the button', async () => {
    device(IPHONE, false);
    const { element, onClick, render, change } = await button();
    const label = () => element.querySelector('label');
    const box = () => element.querySelector<HTMLInputElement>('input[type="checkbox"][switch]')!;
    expect(label()?.getAttribute('aria-hidden')).toBe('true');
    expect(box().checked).toBe(false);
    label()!.click();
    expect(box().checked).toBe(true);
    expect(onClick).toHaveBeenCalledTimes(1);
    // The label survives a change of the text.
    render('Call');
    expect(element.textContent).toBe('Call');
    label()!.click();
    expect(onClick).toHaveBeenCalledTimes(2);
    change(false);
    expect(label()).toBeNull();
    change(true);
    expect(element.querySelectorAll('label')).toHaveLength(1);
  });

  it('does not tick on an iPhone while the button is switched off', async () => {
    device(IPHONE, false);
    const { element, onClick, render } = await button();
    const label = element.querySelector('label')!;
    const box = element.querySelector<HTMLInputElement>('input')!;
    render('Loading', true);
    label.click();
    expect(box.checked).toBe(false);
    // What the tap means is up to the button.
    expect(onClick).toHaveBeenCalledTimes(1);
    render('Fold', false);
    label.click();
    expect(box.checked).toBe(true);
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('leaves the button alone on a computer', async () => {
    device('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Safari/605.1.15', false);
    const { element, onClick } = await button();
    element.click();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(element.children).toHaveLength(1);
  });
});
