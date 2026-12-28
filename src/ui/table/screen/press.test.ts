import type { MouseEvent, PointerEvent } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPress, type PressedBy, type PressOptions } from './press';

type Button = HTMLButtonElement;

/** A button of 100 by 50 px, and a finger or a mouse on it. */
function setUp(options?: PressOptions) {
  const pressed: number[] = [];
  const by: PressedBy[] = [];
  const handlers = createPress((at, who) => {
    pressed.push(at);
    by.push(who);
  }, options);
  const button = {
    dataset: {} as DOMStringMap,
    isDisabled: false,
    matches: () => button.isDisabled,
    toggleAttribute: (_: string, isOn: boolean) => {
      if (isOn) button.dataset.slid = '';
      else delete button.dataset.slid;
    },
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 50 }),
  };
  const event = (more: object) => ({ currentTarget: button, button: 0, pointerId: 1, clientX: 50, clientY: 25, timeStamp: Date.now(), ...more });
  const pointer = (more: object = {}) => event(more) as unknown as PointerEvent<Button>;
  return {
    pressed,
    by,
    button,
    down: (more?: object) => handlers.onPointerDown(pointer(more)),
    move: (more?: object) => handlers.onPointerMove(pointer(more)),
    up: (more?: object) => handlers.onPointerUp(pointer(more)),
    cancel: () => handlers.onPointerCancel(pointer()),
    leave: () => handlers.onPointerLeave(pointer()),
    click: () => handlers.onClick(event({}) as unknown as MouseEvent<Button>),
    wait: (ms: number) => vi.advanceTimersByTime(ms),
  };
}

beforeEach(() => vi.useFakeTimers({ now: 1000 }));
afterEach(() => vi.useRealTimers());

describe('press', () => {
  it('counts once when the finger is lifted, and says when it came down', () => {
    const { down, up, click, wait, pressed } = setUp();
    down();
    wait(80);
    expect(pressed).toEqual([]);
    up();
    click();
    wait(1000);
    expect(pressed).toEqual([1000]);
  });

  it('counts after a long press, when the phone leaves the click out', () => {
    const { down, up, wait, pressed } = setUp();
    down();
    wait(2000);
    up();
    wait(100);
    expect(pressed).toEqual([1000]);
  });

  it('ignores the click of a press that was dealt with already, but not the next press', () => {
    const { down, up, click, wait, pressed } = setUp();
    down();
    up();
    wait(120); // a phone that is busy: the click comes late
    click();
    wait(10);
    expect(pressed).toEqual([1000]);
    down();
    up();
    click();
    wait(10);
    expect(pressed).toEqual([1000, 1130]);
  });

  it('is taken back by sliding off the button, and shows it', () => {
    const { down, move, up, wait, button, pressed } = setUp();
    down();
    move({ clientY: 57 });
    expect('slid' in button.dataset).toBe(true);
    up({ clientY: 57 });
    wait(100);
    expect(pressed).toEqual([]);
    expect('slid' in button.dataset).toBe(false);
    down();
    move({ clientY: 200 });
    move({ clientY: 54 }); // back again, and a little outside is close enough
    up({ clientY: 54 });
    wait(100);
    expect(pressed).toHaveLength(1);
  });

  it('means nothing when the browser takes it, a mouse leaves, or another finger is lifted', () => {
    const { down, up, cancel, leave, wait, pressed } = setUp();
    down();
    cancel();
    up();
    down();
    leave();
    up();
    down();
    up({ pointerId: 2 });
    wait(100);
    expect(pressed).toEqual([]);
  });

  it('ignores the other mouse buttons, and a button that is switched off', () => {
    const { down, up, wait, button, pressed } = setUp();
    down({ button: 2 });
    up({ button: 2 });
    button.isDisabled = true;
    down();
    up();
    wait(100);
    expect(pressed).toEqual([]);
  });

  it('takes a click without a finger: from a key, or a screen reader', () => {
    const { down, up, click, wait, pressed, by } = setUp();
    click();
    wait(0);
    expect(pressed).toEqual([1000]);
    wait(1000);
    down();
    up();
    click();
    wait(0);
    expect(by).toEqual(['key', 'pointer']);
  });

  it('counts at once where nothing can go wrong', () => {
    const { down, up, click, wait, pressed } = setUp({ eager: true });
    down();
    wait(0);
    expect(pressed).toEqual([1000]);
    wait(90);
    up();
    click();
    wait(100);
    expect(pressed).toEqual([1000]);
  });
});
