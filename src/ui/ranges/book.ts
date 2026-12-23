/** Reads the charts and remembers them: a chart never changes. */
import type { Brain, ChartNode, Line } from '@/brain/types';
import type { Setup } from './address';
import { hasChoice, isRaise, lastOf, type Trail, waitingAfter } from './line';

export interface Book {
  /** The chart at the end of a line. Null when it is not in the book, or when nobody has a choice there or later. */
  open(setup: Setup, line: Line): Promise<ChartNode | null>;
  /** What is known without waiting: whether somebody has a decision after this line. */
  has(setup: Setup, line: Line): boolean;
}

/** A page of charts takes about 10 kB. This is more than anybody looks at in one visit. */
const KEPT = 600;

export function createBook({ chart }: Pick<Brain, 'chart'>): Book {
  const pages = new Map<string, Promise<ChartNode | null>>();
  const known = new Map<string, boolean>();
  const keyOf = ({ players, depth }: Setup, line: Line) => `${players}/${depth}/${line}`;

  function open(setup: Setup, line: Line): Promise<ChartNode | null> {
    const key = keyOf(setup, line);
    const page = pages.get(key);
    if (page) return page;
    const loading = chart(setup.players, setup.depth, line).then(
      async (node) => {
        const isDecision = node.position !== null && (hasChoice(node) || (await open(setup, line + node.actions[0].token)) !== null);
        known.set(key, isDecision);
        return isDecision ? node : null;
      },
      (error: unknown) => {
        // Either there is no such line, or something went wrong. The first chart is always there, so there it went wrong.
        pages.delete(key);
        if (line === '') throw error;
        known.set(key, false);
        return null;
      },
    );
    pages.set(key, loading);
    const oldest = pages.keys().next().value;
    if (pages.size > KEPT && oldest !== undefined) pages.delete(oldest);
    return loading;
  }

  return {
    open,
    has: (setup, line) => known.get(keyOf(setup, line)) ?? (waitingAfter(setup.players, line)?.length ?? 0) > 0,
  };
}

/** Follows a line as far as there are charts for it. It always ends at somebody who has a choice. */
export async function follow(book: Book, setup: Setup, line: Line): Promise<Trail> {
  return walk(book, setup, [...line], (_, token) => [token]);
}

/**
 * A line with the sizes left open: "ffRf" is a raise after two folds and one more
 * fold. With short stacks the usual raise may well be all-in.
 */
export type Pattern = string;

export const patternOf = (line: Line): Pattern => line.replace(/[ra]/g, 'R');

/** Follows a pattern as far as there are charts for it. `choose` says which raises come into question, the best one first. */
export const seek = (book: Book, setup: Setup, pattern: Pattern, choose = mostUsual): Promise<Trail> =>
  walk(book, setup, [...pattern], (node, letter) => (letter === 'R' ? choose(node) : [letter]));

/** Whether a trail leads exactly there. */
export function reaches(trail: Trail, goal: Line | Pattern): boolean {
  const { line } = lastOf(trail);
  return line === goal || patternOf(line) === goal;
}

/**
 * One step for every letter, with the first of its tokens that leads all the way:
 * the usual raise may be all-in, and then there is no other one after it.
 */
async function walk(book: Book, setup: Setup, letters: readonly string[], tokensFor: (node: ChartNode, letter: string) => readonly string[]): Promise<Trail> {
  const first = await book.open(setup, '');
  if (!first) throw new Error('The first chart is missing.');

  const goOn = async (trail: Trail): Promise<Trail> => {
    const node = lastOf(trail);
    const { line } = node;
    let farthest = trail;
    if (line.length >= letters.length && hasChoice(node)) return farthest;
    for (const token of hasChoice(node) ? tokensFor(node, letters[line.length]) : [node.actions[0].token]) {
      const next = await book.open(setup, line + token);
      const found = next ? await goOn([...trail, next]) : trail;
      if (found.length > farthest.length) farthest = found;
      if (farthest.length > letters.length) break;
    }
    return farthest;
  };
  return goOn([first]);
}

/** The raises of a chart, the most frequent one first. */
function mostUsual({ actions, total }: ChartNode): readonly string[] {
  return actions
    .map(({ token }, i) => ({ token, share: total[i] }))
    .filter(({ token }) => isRaise(token))
    .sort((a, b) => b.share - a.share)
    .map(({ token }) => token);
}
