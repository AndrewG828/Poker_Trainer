// @vitest-environment jsdom
import { assert, constantFrom, dictionary, oneof, option, property, string } from 'fast-check';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { goBack, navigate, parseRoute, routeHref, SCREENS } from './router';

/** Characters that mean something in a hash turn up often, all others now and then. */
const unit = oneof({ weight: 1, arbitrary: constantFrom(...'?#/%&=+ 41') }, { weight: 2, arbitrary: string({ unit: 'grapheme', minLength: 1, maxLength: 1 }) });
const text = string({ unit, maxLength: 12 });
const word = string({ unit, minLength: 1, maxLength: 12 });

describe('routes', () => {
  it('read back every route they write', async () => {
    await assert(
      property(constantFrom(...SCREENS), option(word), dictionary(word, text, { maxKeys: 4 }), (screen, id, query) => {
        const route = parseRoute(routeHref({ screen, id, query }));
        expect(route).toEqual({ screen, id, query: { ...query } });
      }),
    );
  });

  it('have plain names', () => {
    expect(routeHref('play')).toBe('#play');
    expect(routeHref({ screen: 'hands', id: '42' })).toBe('#hands/42');
    expect(routeHref({ screen: 'ranges', query: { players: '6', depth: '100' } })).toBe('#ranges?players=6&depth=100');
  });

  it.each(['', '#', '#nothing', '#/nothing/42', '#constructor'])('lead home from %j', (hash) => {
    expect(parseRoute(hash)).toEqual({ screen: 'play', id: null, query: {} });
  });

  it('do not know the gallery in the shipped app', () => {
    expect(parseRoute('#kit').screen).toBe('kit');
    vi.stubEnv('DEV', false);
    expect(parseRoute('#kit').screen).toBe('play');
    vi.unstubAllEnvs();
  });

  it('survive a hash somebody typed', () => {
    expect(parseRoute('#/hands/42')).toMatchObject({ screen: 'hands', id: '42' });
    expect(parseRoute('#hands/')).toMatchObject({ screen: 'hands', id: null });
    expect(parseRoute('#hands/50%')).toMatchObject({ screen: 'hands', id: '50%' });
    expect(parseRoute('#ranges?a=1?2')).toMatchObject({ query: { a: '1?2' } });
  });
});

describe('moving between screens', () => {
  const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

  beforeEach(async () => {
    navigate('play');
    await settled();
  });

  it('goes back inside the app', async () => {
    navigate('hands');
    await settled();
    navigate({ screen: 'hands', id: '7' });
    await settled();
    goBack('play');
    await settled();
    expect(location.hash).toBe('#hands');
  });

  it('replaces a screen without a trace, and tells everybody', async () => {
    navigate('hands');
    await settled();
    const entries = history.length;
    let told = 0;
    window.addEventListener('hashchange', () => told++, { once: true });
    navigate('ranges', { replace: true });
    expect(location.hash).toBe('#ranges');
    expect(history.length).toBe(entries);
    expect(told).toBe(1);
    goBack('progress');
    await settled();
    expect(location.hash).toBe('#play');
  });
});
