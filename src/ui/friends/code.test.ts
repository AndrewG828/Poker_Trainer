import { describe, expect, it } from 'vitest';
import { codeIn, spelled } from './code';

describe('the code of a table', () => {
  it('is found in a link and in the message it came with', () => {
    expect(codeIn('http://192.168.1.5:4173/#friends/KXY42')).toBe('KXY42');
    expect(codeIn('Play poker with me: https://example.org/poker/?mock#friends/kxy42')).toBe('KXY42');
    expect(codeIn('Play poker with me. The code of the table is KXY42')).toBe('KXY42');
    expect(codeIn('KXY42 is the code, see you there')).toBe('KXY42');
    expect(['the code is 43bud', 'code: 43bud', 'hey its 43bud'].map(codeIn)).toEqual(['43BUD', '43BUD', '43BUD']);
  });

  it('is written large whatever is typed, and nothing else gets in', () => {
    expect(['k', 'kx', 'kx-y', 'kx y42', 'kxy4299'].map(codeIn)).toEqual(['K', 'KX', 'KXY', 'KXY42', 'KXY42']);
    expect(codeIn('')).toBe('');
  });

  it('is read out letter by letter', () => {
    expect(spelled('KXY42')).toBe('K X Y 4 2');
  });
});
