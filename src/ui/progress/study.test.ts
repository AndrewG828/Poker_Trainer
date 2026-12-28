import { describe, expect, it } from 'vitest';
import type { HandSummary } from '@/coach/types';
import { studyOf } from './study';
import { decision, hand, hands } from './testHands';

const mistake = decision({ grade: 'mistake', lossBb: 1 });
const played = (count: number, change: Partial<HandSummary> = {}) =>
  hands(count, (i) => ({ net: -100, ...(i % 5 === 0 ? { lossBb: 1, decisions: [mistake] } : { decisions: [decision({})] }), ...change }));
const unreviewed = (count: number) => hands(count, () => ({ net: 300, reviewed: false }));

describe('hands that nobody has reviewed yet', () => {
  const reviewed = played(200);
  const [first, second] = [reviewed.slice(0, 100), reviewed.slice(100)];
  const all = [...first, ...unreviewed(60), ...second, ...unreviewed(40)];
  const [mixed, clean] = [studyOf(all, 'all'), studyOf(reviewed, 'all')];

  it('change no number about the play', () => {
    const { report, change, curve, folding, costliest } = clean;
    expect(report.lossPer100).toBeCloseTo(20);
    expect(change).not.toBeNull();
    expect(mixed).toMatchObject({ report, change, curve, folding, costliest });
    expect(mixed.reviewed).toEqual(reviewed);
  });

  it('count for the money', () => {
    expect(mixed.hands).toHaveLength(300);
    expect(mixed.total).toBe(300);
    expect(mixed.winRate!.rate).toBeCloseTo((100 * (200 * -100 + 100 * 300)) / 200 / 300);
  });

  it('belong to the last hundred like any other', () => {
    const last = studyOf(all, '100');
    expect(last.hands).toHaveLength(100);
    expect(last.reviewed).toEqual(second.slice(-60));
  });

  it('may be all there is', () => {
    const { report, change, curve, costliest, reviewed: none } = studyOf(unreviewed(120), 'all');
    expect(none).toEqual([]);
    expect(report).toMatchObject({ hands: 0, lossPer100: 0, decisions: 0 });
    expect([change, curve, costliest]).toEqual([null, null, null]);
  });
});

it('practice hands count for nothing', () => {
  expect(studyOf([hand({ practice: true, net: 5000 }), hand()], 'all')).toMatchObject({ total: 1, hands: [{ practice: false }], reviewed: [{ practice: false }] });
});
