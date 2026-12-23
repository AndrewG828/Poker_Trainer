/** Which key does what in the drill. */

export type Command =
  /** One of the buttons, counted from the left. */
  | { readonly do: 'answer'; readonly index: number }
  | { readonly do: 'next' };

export type KeyPress = Pick<KeyboardEvent, 'key' | 'code' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey' | 'repeat'>;

/** Null for keys that mean nothing here, and for those that belong to the browser. */
export function commandOf({ key, code, shiftKey, ctrlKey, metaKey, altKey, repeat }: KeyPress): Command | null {
  if (ctrlKey || metaKey || altKey || shiftKey || repeat) return null;
  if (key === ' ' || key === 'Enter') return { do: 'next' };
  // By position on the keyboard: French ones have the digits on Shift.
  const digit = /^(?:Digit|Numpad)([1-5])$/.exec(code)?.[1];
  return digit ? { do: 'answer', index: Number(digit) - 1 } : null;
}
