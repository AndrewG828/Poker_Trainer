/** Which key does what at the table. */

export type Command =
  | { readonly do: 'fold' | 'call' | 'bet' | 'all-in' | 'confirm' | 'back' | 'next' | 'review' | 'hint' }
  | { readonly do: 'preset'; readonly index: number }
  | { readonly do: 'size'; readonly direction: 1 | -1; readonly big: boolean };

export type KeyPress = Pick<KeyboardEvent, 'key' | 'code' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey' | 'repeat'>;

const KEYS: Readonly<Record<string, Exclude<Command['do'], 'preset' | 'size'>>> = {
  f: 'fold',
  c: 'call',
  r: 'bet',
  a: 'all-in',
  v: 'review',
  h: 'hint',
  ' ': 'next',
  enter: 'confirm',
  escape: 'back',
};

/** Null for keys that mean nothing here, and for those that belong to the browser. */
export function commandOf({ key, code, shiftKey, ctrlKey, metaKey, altKey, repeat }: KeyPress): Command | null {
  if (ctrlKey || metaKey || altKey) return null;
  // Holding an arrow keeps changing the size. Everything else happens once per press.
  if (key === 'ArrowUp' || key === 'ArrowDown') return { do: 'size', direction: key === 'ArrowUp' ? 1 : -1, big: shiftKey };
  if (repeat || shiftKey) return null;
  // By position on the keyboard: French ones have the digits on Shift.
  const digit = /^(?:Digit|Numpad)([1-5])$/.exec(code)?.[1];
  if (digit) return { do: 'preset', index: Number(digit) - 1 };
  const command = KEYS[key.toLowerCase()];
  return command ? { do: command } : null;
}
