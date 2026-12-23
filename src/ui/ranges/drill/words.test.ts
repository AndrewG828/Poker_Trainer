import { describe, expect, it } from 'vitest';
import type { Answer } from './drill';
import { verdictText } from './words';

const say = (answer: Partial<Answer>, again = false) => verdictText({ mark: 'right', cost: 0, best: 0, choice: 0, ...answer }, again).replaceAll('\u00a0', ' ');

describe('verdictText', () => {
  it('says how it was and what it cost', () => {
    expect(say({})).toBe('Right');
    expect(say({ mark: 'fine' })).toBe('Fine, part of the mix');
    expect(say({ mark: 'fine', best: 1 })).toBe('Fine, costs next to nothing');
    expect(say({ mark: 'wrong', cost: 0.84, best: 1 })).toBe('Wrong, costs about 0.8 bb');
  });

  it('notices when an old mistake went well', () => {
    expect(say({}, true)).toBe('Right this time');
    expect(say({ mark: 'fine' }, true)).toBe('Fine this time');
    expect(say({ mark: 'wrong', cost: 2, best: 1 }, true)).toBe('Wrong, costs about 2 bb');
  });
});
