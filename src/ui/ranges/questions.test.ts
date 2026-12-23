import { describe, expect, it } from 'vitest';
import { waitingAfter } from './line';
import { examplesFor, moveTo, questionOf } from './questions';

const six = { players: 6, depth: 100 };

describe('questions', () => {
  it('knows which question a line asks', () => {
    expect(['', 'ff', 'ffrf', 'ffrfr', 'ffffc'].map(questionOf)).toEqual(['first', 'first', 'raise', 'reraise', null]);
  });

  it('stays in the seat when it can', () => {
    // The button: opens, meets the cutoff, and is raised by the big blind.
    expect(examplesFor('first', six, 'ffrf'.slice(0, 3))).toEqual(['fff']);
    expect(examplesFor('raise', six, 'fff')).toEqual(['ffR']);
    expect(examplesFor('reraise', six, 'fff')[0]).toBe('fffRfR');
  });

  it('finds a neighbour where a seat cannot be asked', () => {
    // The first player cannot meet a raise, and nobody is left to open when the big blind acts.
    expect(examplesFor('raise', six, '')).toEqual(['R']);
    expect(examplesFor('first', six, 'fffrf')).toEqual(['fff']);
  });

  it('only asks what the rules allow, at every table', () => {
    for (let players = 2; players <= 8; players++) {
      for (let seat = 0; seat < players; seat++) {
        for (const question of ['first', 'raise', 'reraise'] as const) {
          for (const pattern of examplesFor(question, { players, depth: 100 }, 'f'.repeat(Math.min(seat, players - 2)))) {
            const line = pattern.replaceAll('R', 'r');
            expect(waitingAfter(players, line)?.length, `${players} players, ${line}`).toBeGreaterThan(0);
            expect(questionOf(line)).toBe(question);
          }
        }
      }
    }
  });
});

describe('moveTo', () => {
  it('keeps the button and the blinds when early seats come and go', () => {
    expect(moveTo(8, six, 'ffrff')).toBe('ffffRff');
    expect(moveTo(3, six, 'fff')).toBe('');
    expect(moveTo(6, { players: 8, depth: 100 }, 'ffffrf')).toBe('ffRf');
  });

  it('asks the same question when heads-up comes in', () => {
    expect(moveTo(2, six, 'ffrff')).toBe('R');
    expect(moveTo(2, six, 'ff')).toBe('');
    expect(moveTo(6, { players: 2, depth: 100 }, 'rr')).toBe('fffRfR');
  });
});
