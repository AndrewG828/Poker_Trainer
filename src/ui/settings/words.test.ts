import { describe, expect, it } from 'vitest';
import { BackupError } from '@/store/backup';
import { countOf, dayOf, exploitWord, glassWord, messageOf } from './words';

describe('words for the settings', () => {
  it('names both ends and the middle of the sliders', () => {
    expect([0, 0.5, 1].map(glassWord)).toEqual(['Clear', 'Regular', 'Tinted']);
    expect([0, 0.05, 0.7, 0.9, 1].map(exploitWord)).toEqual(['Not at all', 'A little', 'Clearly', 'Strongly', 'All they can']);
  });

  it('counts in plain words', () => {
    expect([0, 1, 2, 1204].map((n) => countOf(n, 'hand'))).toEqual(['No hands', '1 hand', '2 hands', '1,204 hands']);
  });

  it('says today until midnight', () => {
    const now = new Date(2026, 2, 9, 23, 59);
    expect(dayOf(new Date(2026, 2, 9, 0, 1).getTime(), now)).toBe('Today');
    expect(dayOf(new Date(2026, 2, 8, 23, 59).getTime(), now)).toBe('8 Mar 2026');
    expect(dayOf(new Date(2025, 2, 9).getTime(), now)).toBe('9 Mar 2025');
  });

  it('passes on what was written for the player, and nothing technical', () => {
    expect(messageOf(new BackupError('This backup is damaged.'))).toBe('This backup is damaged.');
    expect(messageOf(new TypeError('x is undefined'))).toBe('That did not work. Please try again.');
    expect(messageOf('?')).toBe('That did not work. Please try again.');
  });
});
