import { describe, expect, it } from 'vitest';
import type { KeyPress } from '@/ui/kit';
import { commandOf } from './keys';

const press = (key: string, code: string, more: Partial<KeyPress> = {}) =>
  commandOf({ key, code, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, repeat: false, ...more });

describe('commandOf', () => {
  it('answers with the digits, on every keyboard', () => {
    expect(press('1', 'Digit1')).toEqual({ do: 'answer', index: 0 });
    expect(press('5', 'Numpad5')).toEqual({ do: 'answer', index: 4 });
    // A French keyboard.
    expect(press('é', 'Digit2')).toEqual({ do: 'answer', index: 1 });
    expect(press('6', 'Digit6')).toBeNull();
    expect(press('End', 'Numpad1')).toEqual({ do: 'answer', index: 0 });
  });

  it('goes on with space and enter', () => {
    expect(press(' ', 'Space')).toEqual({ do: 'next' });
    expect(press('Enter', 'NumpadEnter')).toEqual({ do: 'next' });
  });

  it.each<Partial<KeyPress>>([{ repeat: true }, { metaKey: true }, { ctrlKey: true }, { altKey: true }, { shiftKey: true }])('leaves a key alone with %j', (more) => {
    expect(press('1', 'Digit1', more)).toBeNull();
    expect(press(' ', 'Space', more)).toBeNull();
  });
});
