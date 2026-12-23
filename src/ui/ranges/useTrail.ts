import { useEffect, useReducer, useState } from 'react';
import type { Line } from '@/brain/types';
import type { Setup } from './address';
import { type Book, follow } from './book';
import { lastOf, type Trail, waitingAfter } from './line';

interface Found {
  /** Null until the first one is there. */
  readonly trail: Trail | null;
  /** False while the charts are still the ones from before. */
  readonly isCurrent: boolean;
}

/**
 * The charts along a line. While the next ones are on their way the last ones stay,
 * so nothing flickers. A line that the book does not have ends where the charts end.
 */
export function useTrail(book: Book, { players, depth }: Setup, line: Line): Found {
  const wanted = `${players}/${depth}/${line}`;
  const [found, setFound] = useState<{ readonly trail: Trail; readonly wanted: string } | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let isWanted = true;
    follow(book, { players, depth }, line).then(
      (trail) => {
        if (isWanted) setFound({ trail, wanted: `${players}/${depth}/${line}` });
      },
      (reason: unknown) => {
        if (isWanted) setError(reason);
      },
    );
    return () => {
      isWanted = false;
    };
  }, [book, players, depth, line]);
  if (error) throw error;
  return { trail: found && found.trail, isCurrent: found?.wanted === wanted };
}

/** Looks up what can come after any chart of a trail, so that nothing is offered that leads nowhere. */
export function useLookahead(book: Book, setup: Setup, trail: Trail | null): void {
  const { players, depth } = setup;
  const [, showNews] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!trail) return;
    let isWanted = true;
    const { line } = lastOf(trail);
    const later = waitingAfter(players, line)?.slice(1) ?? [];
    const lines = [...later.map((_, i) => line + 'f'.repeat(i + 1)), ...trail.flatMap((node) => node.actions.map(({ token }) => node.line + token)).reverse()];
    const look = async () => {
      for (const next of lines) {
        if (!isWanted) return;
        await book.open({ players, depth }, next);
      }
      if (isWanted) showNews();
    };
    void look();
    return () => {
      isWanted = false;
    };
  }, [book, players, depth, trail]);
}
