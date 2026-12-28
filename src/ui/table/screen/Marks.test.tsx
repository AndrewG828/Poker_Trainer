// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { createGuard } from './guard';
import { Marks } from './Marks';

it('a street that waits for its grade never reads like something the player did', () => {
  const marks = ([0, 1, 2, 3] as const).map((street) => ({ index: street, street, decision: null }));
  const page = document.createElement('div');
  page.innerHTML = renderToStaticMarkup(<Marks marks={marks} units={{ units: 'bb', bb: 200 }} isReviewing guard={createGuard()} onDecision={() => {}} />);
  expect(page.querySelectorAll('button')).toHaveLength(4);
  expect(page.textContent).not.toMatch(/check|call|bet|rais|fold/i);
});
