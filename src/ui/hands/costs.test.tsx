// @vitest-environment jsdom
import * as fc from 'fast-check';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';
import { expect, it } from 'vitest';
import type { HandSummary } from '@/coach/types';
import { average, lossIn, short } from '@/coach/words';
import type { AmountUnits } from '@/poker/format';
import { changeSettings } from '@/store/settings';
import { sampleReview } from '@/store/testing';
import { STAKES } from '@/ui/lobby/setup';
import { decision as judged, hand as made } from '@/ui/progress/testHands';
import { VerdictHead } from '@/ui/review/Verdict';
import { createGuard } from '@/ui/table/screen/guard';
import { shortAmount } from '@/ui/table/screen/labels';
import { Marks } from '@/ui/table/screen/Marks';
import { HandRow } from './HandRow';
import { dayTotal } from './listing';
import { Remembered } from './Remembered';

const [SAMPLE] = sampleReview('hand-1').decisions;

function page(ui: ReactNode): HTMLElement {
  const el = document.createElement('div');
  el.innerHTML = renderToStaticMarkup(ui);
  return el;
}
const textOf = (el: HTMLElement, selector: string): string => el.querySelector(selector)?.textContent.replace('\u00a0', ' ').trim() ?? '';

/** The same mistake in every place that names its cost, without the words around the number. */
function everywhere(lossBb: number, { units, bb }: AmountUnits): Record<string, string> {
  changeSettings({ units });
  const money = { units, bb };
  const decision = { ...SAMPLE, verdict: { ...SAMPLE.verdict, lossBb, loss: lossIn(lossBb, bb) } };
  const hand: HandSummary = made({ bb, lossBb: short(lossBb), decisions: [judged({ grade: 'mistake', lossBb: short(lossBb) })] });
  const list = page(<HandRow hand={hand} href="" units={units} />);
  const old = page(<Remembered hand={hand} isOld />);
  const dock = page(<Marks marks={[{ index: 0, street: 0, decision }]} units={money} isReviewing={false} guard={createGuard()} onDecision={() => {}} />);
  return {
    card: textOf(page(<VerdictHead decision={decision} units={money} />), '.rv-cost').replace(/^.*\u2212/, ''),
    row: textOf(list, '.hh-verdict .num').replace('\u2212', ''),
    heard: /about (\S+)(?: big blinds)? given up/.exec(list.querySelector('a')!.getAttribute('aria-label')!)?.[1] ?? '',
    remembered: textOf(old, '.k-row-value').replace('\u2212', ''),
    day: dayTotal({ leak: null, filter: 'mistakes' }, [hand], units).replace(' given up', '').replace('\u00a0', ' '),
    chip: textOf(dock, '.dock-mark').replace(/^.*\u2212/, ''),
  };
}

it('a mistake costs the same on the card, under the table, in the list and in an old hand', async () => {
  await fc.assert(
    fc.property(fc.double({ min: 0.06, max: 9, noNaN: true }), fc.constantFrom(...STAKES), fc.constantFrom('bb' as const, 'money' as const), (lossBb, bb, units) => {
      const { card, row, heard, remembered, day, chip } = everywhere(lossBb, { units, bb });
      expect(card).toMatch(/\d/);
      expect({ row, remembered }).toEqual({ row: card, remembered: card });
      expect(heard).toBe(card.replace(' bb', ''));
      if (units === 'bb' || !card.includes(',')) expect(day).toBe(card);
      const cents = Math.round(Number(card.replace(/[$,]| bb/g, '')) * (units === 'bb' ? bb : 100));
      expect(chip).toBe(shortAmount(cents, { units, bb }));
      expect(average(lossIn(lossBb, bb), bb, units).replace('\u00a0', ' ')).toBe(card);
    }),
    { numRuns: 400 },
  );
});

it('names no cost where that would be nothing', () => {
  const { row, heard, card, chip } = everywhere(0.04, { units: 'bb', bb: 200 });
  expect({ row, heard, card }).toEqual({ row: '', heard: '', card: '' });
  expect(chip).toMatch(/Mistake$/);
});
