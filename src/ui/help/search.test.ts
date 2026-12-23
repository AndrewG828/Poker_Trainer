import { describe, expect, it } from 'vitest';
import { GLOSSARY } from '@/coach/glossary';
import { findTerms } from './search';

const titles = (query: string) => findTerms(query).map(({ title }) => title);

describe('findTerms', () => {
  it('lists every term once, by the alphabet, when nothing is typed', () => {
    expect(titles('')).toHaveLength(Object.keys(GLOSSARY).length);
    expect(new Set(titles('')).size).toBe(titles('').length);
    expect(titles('  ')).toEqual(titles(''));
    expect([...titles('')].sort((a, b) => a.localeCompare(b, 'en'))).toEqual(titles(''));
  });

  it.each(Object.values(GLOSSARY))('finds $title by its own name, first of all', ({ title }) => {
    expect(titles(title)[0]).toBe(title);
    expect(titles(title.toUpperCase())[0]).toBe(title);
  });

  it.each(['3-bet', '3bet', '3 bet', '3-BET '])('does not care how “%s” is written', (query) => {
    expect(titles(query)[0]).toBe('3-bet');
  });

  it('puts names before texts', () => {
    const found = titles('bluff');
    const named = found.filter((title) => title.toLowerCase().includes('bluff'));
    expect(named.length).toBeGreaterThan(2);
    expect(found.slice(0, named.length)).toEqual(named);
    expect(found.length).toBeGreaterThan(named.length);
  });

  it('needs every word, in any order', () => {
    expect(titles('ace flop')).toEqual(titles('flop ace'));
    expect(titles('ace flop')).toContain('Range advantage');
    expect(titles('ace xylophone')).toEqual([]);
  });
});
