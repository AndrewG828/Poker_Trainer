// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { HandSummary } from '@/coach/types';
import { MoneySection } from './MoneySection';
import { studyOf } from './study';
import { hands } from './testHands';

const text = (played: readonly HandSummary[]): string => {
  const page = document.createElement('div');
  page.innerHTML = renderToStaticMarkup(<MoneySection study={studyOf(played, 'all')} now={0} />);
  return page.textContent;
};

it('says which hands the result leaves out, because the money beside it counts them all', () => {
  const reviewed = hands(32, () => ({ net: -1000 }));
  const unreviewed = hands(12, () => ({ net: 2000, reviewed: false }));
  expect(text(reviewed)).not.toContain('not reviewed yet');
  expect(text([...reviewed, unreviewed[0]])).toContain('Both lines leave out the one hand that is not reviewed yet.');
  expect(text([...reviewed, ...unreviewed])).toContain('Both lines leave out the 12 hands that are not reviewed yet.');
});
