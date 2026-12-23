import { describe, expect, it } from 'vitest';
import type { KeyPress } from '@/ui/kit';
import { commandOf } from './keys';

const press = (key: string, more: Partial<KeyPress> = {}) => {
  const code = /^\d$/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`;
  return commandOf({ key, code, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, repeat: false, ...more });
};

describe('commandOf', () => {
  it('knows the keys of the table', () => {
    const keys = { f: 'fold', c: 'call', r: 'bet', a: 'all-in', v: 'review', h: 'hint', ' ': 'next', Enter: 'confirm', Escape: 'back' };
    for (const [key, command] of Object.entries(keys)) expect(press(key)).toEqual({ do: command });
    expect(press('F')).toEqual({ do: 'fold' }); // caps lock
    expect(press('x')).toBeNull();
  });

  it('chooses sizes with the digits, wherever the keyboard has them', () => {
    expect(press('1')).toEqual({ do: 'preset', index: 0 });
    expect(press('5')).toEqual({ do: 'preset', index: 4 });
    expect(press('6')).toBeNull();
    expect(press('2', { code: 'Numpad2' })).toEqual({ do: 'preset', index: 1 });
    expect(press('é', { code: 'Digit2' })).toEqual({ do: 'preset', index: 1 }); // the 2 of a French keyboard
  });

  it('changes the size with the arrows, in big steps with Shift, and keeps going while they are held', () => {
    expect(press('ArrowUp')).toEqual({ do: 'size', direction: 1, big: false });
    expect(press('ArrowDown', { shiftKey: true })).toEqual({ do: 'size', direction: -1, big: true });
    expect(press('ArrowUp', { repeat: true })).toEqual({ do: 'size', direction: 1, big: false });
  });

  it('leaves held keys and the shortcuts of the browser alone', () => {
    expect(press('r', { repeat: true })).toBeNull();
    expect(press('r', { metaKey: true })).toBeNull();
    expect(press('c', { ctrlKey: true })).toBeNull();
    expect(press('f', { altKey: true })).toBeNull();
    expect(press('f', { shiftKey: true })).toBeNull();
    expect(press('ArrowUp', { metaKey: true })).toBeNull();
  });
});
