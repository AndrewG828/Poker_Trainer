import { describe, expect, it } from 'vitest';
import { contrast, INK_DARK, INK_LIGHT, inkOn, luminance, READABLE } from './color';

describe('colour', () => {
  it('follows the WCAG definitions', () => {
    expect(luminance('#000000')).toBe(0);
    expect(luminance('#FFFFFF')).toBeCloseTo(1);
    expect(contrast('#FFFFFF', '#000000')).toBeCloseTo(21);
    expect(contrast('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
    expect(contrast('#3D6EE6', '#101318')).toBeCloseTo(contrast('#101318', '#3D6EE6'));
  });

  it('puts dark ink on light action colours and white ink on the others', () => {
    for (const light of ['#3CCB9F', '#FFD166', '#FF8C42', '#A7E3A1']) expect(inkOn(light)).toBe(INK_DARK);
    for (const dark of ['#3D6EE6', '#DF3137', '#8F1238']) expect(inkOn(dark)).toBe(INK_LIGHT);
  });

  it('is stricter with a label than with a large letter', () => {
    const between = '#BD6831';
    expect([inkOn(between), inkOn(between, READABLE)]).toEqual([INK_LIGHT, INK_DARK]);
    expect(contrast(between, INK_DARK)).toBeGreaterThan(READABLE);
  });
});
