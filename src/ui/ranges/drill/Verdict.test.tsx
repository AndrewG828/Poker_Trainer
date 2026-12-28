// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { classFromName, parseCards } from '@/poker/cards';
import { afterRaise, chartOf } from '../testing';
import { judge } from './grade';
import { Verdict } from './Verdict';

it('says that two plays are too close to tell apart, instead of what the answer costs', () => {
  const trail = afterRaise(chartOf('fcr', { A2o: { mix: [0, 1, 0], ev: [0, 0.2, -0.4] } }));
  const hand = classFromName('A2o');
  const [high, low] = parseCards('Ah 2c');
  const said = (choice: number) => {
    const deal = { players: 6, depth: 100, line: 'ffr', hand, trail, cards: [high, low], again: false } as const;
    return renderToStaticMarkup(<Verdict deal={deal} answer={{ choice, ...judge(trail, hand, choice) }} isRoomy={false} />).replaceAll('\u00a0', ' ');
  };
  const [fold, raise] = [0, 2];
  expect(said(fold)).toContain('Fine, worth about the same');
  expect(said(fold)).toContain('Calling looks about 0.2 bb better than folding, but the two are too close to tell apart.');
  expect(said(raise)).toContain('Wrong, costs about 0.6 bb');
  expect(said(raise)).toContain('Calling earns about 0.6 bb more than raising.');
});
