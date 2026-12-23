import { describe, expect, it, vi } from 'vitest';
import { createMockBrain } from '@/brain/mock';
import { createBook, follow, patternOf, reaches, seek } from './book';
import { lastOf } from './line';
import { chartOf, SHORT_STACKS } from './testing';

const setup = { players: 6, depth: 100 };

describe('createBook', () => {
  it('asks for every chart once', async () => {
    const chart = vi.fn(async (_: number, __: number, line: string) => chartOf('fr', {}, { line }));
    const book = createBook({ chart });
    const [a, b] = await Promise.all([book.open(setup, 'ff'), book.open(setup, 'ff')]);
    expect(a).toBe(b);
    expect(chart).toHaveBeenCalledTimes(1);
  });

  it('has nothing where nobody acts, and learns what is missing', async () => {
    const book = createBook({
      chart: async (_, __, line) => {
        if (line === 'ffr') throw new Error('There is no chart for the line.');
        return chartOf('fr', {}, { line, position: line === 'fffff' ? null : 'CO' });
      },
    });
    expect(book.has(setup, 'ffr')).toBe(true);
    expect(await book.open(setup, 'ffr')).toBeNull();
    expect(book.has(setup, 'ffr')).toBe(false);
    expect(book.has(setup, 'fffff')).toBe(false);
    expect(await book.open(setup, 'fffff')).toBeNull();
  });

  it('knows no decision where a seat can only fold and nobody has a choice after it', async () => {
    const book = createBook({ chart: async (_, __, line) => chartOf(line === 'aa' ? 'f' : 'fa', {}, { line, position: line.length > 2 ? null : 'CO' }) });
    expect(await book.open(setup, 'a')).not.toBeNull();
    expect(await book.open(setup, 'aa')).toBeNull();
    expect(book.has(setup, 'aa')).toBe(false);
  });

  it('tells when the charts themselves are not there, and tries again', async () => {
    let isDown = true;
    const book = createBook({
      chart: async (_, __, line) => {
        if (isDown) throw new Error('No connection');
        return chartOf('fr', {}, { line });
      },
    });
    await expect(book.open(setup, '')).rejects.toThrow('No connection');
    isDown = false;
    expect(await book.open(setup, '')).not.toBeNull();
  });
});

describe('following a line', () => {
  const book = createBook(createMockBrain({ delay: 0 }));

  it('brings all charts on the way', async () => {
    const trail = await follow(book, setup, 'ffr');
    expect(trail.map(({ line, position }) => `${line || '-'} ${position}`)).toEqual(['- LJ', 'f HJ', 'ff CO', 'ffr BTN']);
  });

  it('stops where the charts stop', async () => {
    const trail = await follow(book, setup, 'ffcrrrrrr');
    expect(lastOf(trail).line).toBe('ff');
    expect(reaches(trail, 'ffcrrrrrr')).toBe(false);
  });

  it('finds the usual raise for a pattern, all-in where the stacks are short', async () => {
    const deep = await seek(book, setup, 'fffRfR');
    expect(patternOf(lastOf(deep).line)).toBe('fffRfR');
    expect(lastOf(deep).position).toBe('BTN');
    const short = await seek(book, { players: 6, depth: 20 }, 'fffRfR');
    expect(reaches(short, 'fffRfR')).toBe(true);
  });

  it('passes the seats that can only fold, on to the next decision', async () => {
    // A raise, an all-in and a call: the blinds have no choice, and then it is up to the first player.
    const charts: Readonly<Record<string, string>> = { '': 'fr', r: 'fa', ra: 'fc', rac: 'f', racf: 'f', racff: 'fc' };
    const blinds = createBook({
      chart: async (_, __, line) => {
        if (!(line in charts)) throw new Error('There is no chart for the line.');
        return chartOf(charts[line], {}, { line });
      },
    });
    const end = async (line: string) => lastOf(await follow(blinds, setup, line)).line;
    expect(await end('ra')).toBe('ra');
    expect(await end('rac')).toBe('racff');
    expect(await end('racf')).toBe('racff');
    // What a link says about them makes no difference.
    expect(await end('raccc')).toBe('racff');
    expect(reaches(await follow(blinds, setup, 'raccc'), 'raccc')).toBe(false);
    expect(reaches(await seek(blinds, setup, 'RRcff'), 'RRcff')).toBe(true);
  });

  it('takes the other raise where nobody can answer the usual one with a raise', async () => {
    const short = createBook(SHORT_STACKS);
    const goal = async (pattern: string) => lastOf(await seek(short, { players: 2, depth: 12 }, pattern)).line;
    expect(await goal('R')).toBe('a');
    expect(await goal('RR')).toBe('ra');
    // As far as it goes.
    expect(await goal('RRR')).toBe('ra');
  });
});
