// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ReviewedDecision } from '@/coach/types';
import { sampleReview } from '@/store/testing';
import { GRADE_WORDS } from '@/ui/kit';
import { Spoken } from './Spoken';

let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.body.firstElementChild as HTMLElement);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

const [JUDGED] = sampleReview('hand-1').decisions;
const VERDICT = `${GRADE_WORDS[JUDGED.verdict.grade]}. ${JUDGED.text.headline}.`;

/** Shows a frame and returns what is said about it. */
function hear(frame: number, judged?: ReviewedDecision): string {
  act(() => root.render(<Spoken frame={frame} text={`Moment ${frame}`} judged={judged} />));
  return document.querySelector('[role="status"]')!.textContent.trim();
}

it('leaves every step forward to the felt, and says where a jump or a step back has led', () => {
  hear(4);
  expect(hear(5)).toBe('');
  expect(hear(6)).toBe('');
  expect(hear(5)).toBe('Moment 5.');
  expect(hear(6)).toBe('');
  expect(hear(12)).toBe('Moment 12.');
  expect(hear(0)).toBe('Moment 0.');
});

it('says the verdict however the decision was reached', () => {
  hear(4);
  expect(hear(5, JUDGED)).toBe(VERDICT);
  expect(hear(9, JUDGED)).toBe(`Moment 9. ${VERDICT}`);
  expect(hear(10)).toBe('');
});

it('calls an error that is right against these players a good read', () => {
  const read: ReviewedDecision = { ...JUDGED, verdict: { ...JUDGED.verdict, grade: 'good', read: true } };
  expect(hear(3, read)).toContain(`Good read. ${read.text.headline}.`);
});
