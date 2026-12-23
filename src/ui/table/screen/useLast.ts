import { useState } from 'react';

/** The last value that was there, for things that still have to leave the screen. */
export function useLast<T>(value: T | null): T | null {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) setLast(value);
  return value ?? last;
}
