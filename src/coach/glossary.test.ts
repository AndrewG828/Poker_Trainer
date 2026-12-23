import { describe, expect, it } from 'vitest';
import { GLOSSARY } from './glossary';
import type { TermKey } from './types';

const terms = Object.entries(GLOSSARY) as [TermKey, (typeof GLOSSARY)[TermKey]][];

describe('glossary', () => {
  it.each(terms)('explains %s in two short sentences', (_, { title, text }) => {
    expect(title.length).toBeGreaterThan(1);
    expect(text.split(/(?<=[.!?])\s+/).length).toBeLessThanOrEqual(2);
    expect(text.split(' ').length).toBeLessThanOrEqual(45);
    expect(text).toMatch(/^[A-Z].*\.$/);
  });

  it('has a different title for every term', () => {
    expect(new Set(terms.map(([, { title }]) => title)).size).toBe(terms.length);
    expect(terms).toHaveLength(29);
  });
});
