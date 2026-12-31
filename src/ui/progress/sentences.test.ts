import { describe, expect, it } from 'vitest';
import type { StatLine } from '@/coach/types';
import { bbs, changeWords, gradeWords, inBb, inBbColumn, missingWords, seatWords, statWords, streetWords, winRateWords } from './sentences';

describe('big blinds per 100 hands', () => {
  it('have tenths up to a hundred, and none from there on', () => {
    expect([6.31, -38.24, 12, 99.94, 99.96, 271.4, -1234.5].map((bb) => bbs(bb))).toEqual(['6.3', '−38.2', '12', '99.9', '100', '271', '−1,234']);
    expect(bbs(0.5, { sign: true })).toBe('+0.5');
    expect(inBb(0)).toBe('0\u00a0bb');
  });

  it('stand below each other in a column', () => {
    expect([5, 0, 39.52, 99.96, 145].map(inBbColumn)).toEqual(['5.0\u00a0bb', '0.0\u00a0bb', '39.5\u00a0bb', '100\u00a0bb', '145\u00a0bb']);
  });
});

describe('sentences', () => {
  it('a win rate is only called winning or losing when luck cannot explain it', () => {
    expect(winRateWords({ rate: 20, margin: 60 })).toMatch(/Too early/);
    expect(winRateWords({ rate: -20, margin: 60 })).toMatch(/Too early/);
    expect(winRateWords({ rate: 20, margin: 9 })).toMatch(/winning/);
    expect(winRateWords({ rate: -20, margin: 9 })).toMatch(/losing/);
  });

  it('hands without a review are named, and what they still count for', () => {
    expect([0, 1, 1200].map((missing) => missingWords(missing))).toEqual(['', '. 1 not reviewed yet, so only its money counts.', '. 1,200 not reviewed yet, so only their money counts.']);
    expect(missingWords(2, false)).toBe('. 2 not reviewed yet, so their decisions do not count yet.');
  });

  it('a change names both numbers', () => {
    const change = { trend: 'better', now: 6.31, before: 12, hands: 1000 } as const;
    expect(changeWords({ ...change, isSplit: false }).join('')).toBe('Better than the 1,000 hands before (12\u00a0bb)');
    expect(changeWords({ ...change, isSplit: true }).join('')).toBe('Getting better: 12\u00a0bb in the older half of these hands, 6.3\u00a0bb in the newer half');
  });

  const stat = (key: string, signal: StatLine['signal']): StatLine => ({ key, label: key, help: '', you: 0.5, target: 0.4, chances: 100, signal });

  it('statistics are summed up by what is off balance', () => {
    expect(statWords([stat('vpip', 'too-high'), stat('pfr', 'too-low'), stat('cbet', 'fine')])).toBe('You play too many hands and raise too little before the flop');
    expect(statWords([stat('vpip', 'too-high'), stat('pfr', 'too-low'), stat('cbet', 'too-low')])).toMatch(/, among other things$/);
    expect(statWords([stat('vpip', 'fine'), stat('wonShowdown', 'unknown')])).toBe('Nothing is clearly off balance');
  });

  it('costs are summed up in words', () => {
    expect(gradeWords({ grade: 'blunder', decisions: '4%', loss: 0.72 })).toBe('Blunders are 4% of your decisions and 72% of what you give up');
    expect(gradeWords(null)).toBe('You gave nothing away');
    expect(streetWords({ streets: [2, 3], share: 0.71 })).toBe('71% of it happens on the turn and on the river');
    expect(seatWords([{ position: 'BTN', hands: 60, per100: 4 }, { position: 'BB', hands: 60, per100: 9 }])).toBe('So far you give up most in the big blind');
    expect(seatWords([{ position: 'BTN', hands: 60, per100: 0 }])).toMatch(/next to nothing/);
  });
});
