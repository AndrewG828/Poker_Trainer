import { useEffect, useRef } from 'react';

/** Nobody reads a question faster than this. What comes sooner is the second half of a double tap. */
const READ_MS = 500;

/**
 * For a question that appears where the finger just was, and whose answer cannot be taken back.
 * Tells whether it has been on screen long enough for a tap to be an answer.
 */
export function useReadTime(): () => boolean {
  const since = useRef(Infinity);
  useEffect(() => {
    since.current = performance.now();
  }, []);
  return () => performance.now() - since.current >= READ_MS;
}
