// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dragSheet, releaseVelocity, settle } from './sheetDrag';
import type { Release } from './sheetDrag';

const slow = (dy: number) => ({ dy, velocity: 0 });
const flick = (velocity: number) => ({ dy: velocity * 30, velocity });

describe('settle', () => {
  it('ignores a nudge', () => {
    for (const dy of [-40, 0, 60]) expect(settle(slow(dy), 345, true, false)).toBe('stay');
  });

  it('grows when pulled up, if there is a larger size', () => {
    expect(settle(slow(-60), 345, true, false)).toBe('grow');
    expect(settle(flick(-0.6), 345, true, false)).toBe('grow');
    expect(settle(slow(-300), 654, false, true)).toBe('stay');
  });

  it('closes from its smallest size after a third of its height', () => {
    expect(settle(slow(100), 345, true, false)).toBe('stay');
    expect(settle(slow(120), 345, true, false)).toBe('close');
    expect(settle(flick(1.2), 345, true, false)).toBe('close');
  });

  it('shrinks first when it is large, and closes only after a long way or a strong flick', () => {
    expect(settle(slow(150), 654, false, true)).toBe('shrink');
    expect(settle(slow(450), 654, false, true)).toBe('close');
    expect(settle(flick(2.4), 654, false, true)).toBe('close');
  });
});

describe('releaseVelocity', () => {
  const swipe = [0, 16, 32, 48].map((t) => ({ y: t * 2, t }));

  it('is the speed of the last moments', () => {
    expect(releaseVelocity(swipe, 50)).toBeCloseTo(2);
    expect(releaseVelocity([{ y: -900, t: -1000 }, ...swipe], 50)).toBeCloseTo(2);
  });

  it('is zero after the finger has come to rest', () => {
    expect(releaseVelocity(swipe, 400)).toBe(0);
    expect(releaseVelocity([], 0)).toBe(0);
    expect(releaseVelocity([{ y: 5, t: 10 }], 10)).toBe(0);
  });
});

describe('dragging by the head', () => {
  let sheet: HTMLElement;
  let head: HTMLElement;
  let close: HTMLElement;
  let undo: () => void;
  let released: Release[];
  let time: number;

  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    document.body.innerHTML = '<div id="sheet"><div id="head"><button>Close</button></div><div id="body"></div></div>';
    sheet = document.getElementById('sheet') as HTMLElement;
    head = document.getElementById('head') as HTMLElement;
    close = head.querySelector('button') as HTMLElement;
    head.setPointerCapture = () => {};
    released = [];
    time = 0;
    undo = dragSheet(sheet, { head, body: document.getElementById('body') as HTMLElement, canGrow: () => false, onRelease: (r) => released.push(r) });
  });
  afterEach(() => {
    undo();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  const fire = (on: HTMLElement, type: string, clientY: number, buttons: number) => {
    const e = new MouseEvent(type, { bubbles: true, clientY, buttons });
    Object.defineProperties(e, { pointerId: { value: 1 }, timeStamp: { value: (time += 16) } });
    on.dispatchEvent(e);
  };
  const isDragging = () => 'dragging' in sheet.dataset;

  it('leaves a shaky press on a button alone, but follows a real pull that starts there', () => {
    fire(close, 'pointerdown', 100, 1);
    fire(close, 'pointermove', 106, 1);
    expect(isDragging()).toBe(false);
    fire(close, 'pointerup', 106, 0);
    expect(released).toEqual([]);

    fire(close, 'pointerdown', 100, 1);
    fire(close, 'pointermove', 130, 1);
    expect(isDragging()).toBe(true);
  });

  it('forgets a press that ended outside the head', () => {
    fire(head, 'pointerdown', 100, 1); // the pointer leaves in one jump and is let go elsewhere
    fire(head, 'pointermove', 110, 0);
    fire(head, 'pointermove', 140, 0);
    expect(isDragging()).toBe(false);
  });

  it('does not count a pull as a flick when the finger rested before it let go', () => {
    fire(head, 'pointerdown', 100, 1);
    for (const y of [110, 125, 140, 160]) fire(head, 'pointermove', y, 1);
    time += 500;
    fire(head, 'pointerup', 160, 0);
    expect(released).toHaveLength(1);
    expect(released[0].velocity).toBe(0);
  });
});
