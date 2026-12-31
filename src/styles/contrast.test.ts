/* Can everything be read? Every pair of text and ground that the design system offers, reckoned from the stylesheets. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast, inkOn, READABLE } from '@/ui/kit/color';

/** Red, green and blue from 0 to 255, and how much of it covers what lies under it. */
type Paint = readonly [number, number, number, number];

const read = (file: string): string => readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('tokens.css');
const glass = read('glass.css');
const kit = read('components.css');
const felt = read('../ui/table/felt/felt.css');

function paint(text: string): Paint {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex;
    return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4), 16), 1];
  }
  const [r, g, b, alpha = 1] = (/^rgb\(([\d\s./]+)\)$/.exec(text)?.[1] ?? '').split(/[\s/]+/).map(Number);
  if (![r, g, b, alpha].every(Number.isFinite)) throw new Error(`not a colour: "${text}"`);
  return [r, g, b, alpha];
}

function valueOf(css: string, selector: string, property: string): string {
  const at = css.indexOf(`${selector} {`);
  const rule = at < 0 ? '' : css.slice(at, css.indexOf('}', at));
  const text = new RegExp(`[{;\\s]${property}:\\s*([^;}]+)`).exec(rule)?.[1].trim();
  if (!text) throw new Error(`${selector} has no ${property}`);
  return text;
}
const from = (css: string, selector: string, property: string): Paint => paint(valueOf(css, selector, property));
const number = (css: string, selector: string, property: string): number => Number(valueOf(css, selector, property));

const over = ([r, g, b, alpha]: Paint, ground: Paint): Paint => [...[r, g, b].map((channel, i) => channel * alpha + ground[i] * (1 - alpha)), 1] as unknown as Paint;
const stack = (ground: Paint, ...layers: readonly Paint[]): Paint => layers.reduce((below, layer) => over(layer, below), ground);
const hex = (color: Paint): string => `#${color.slice(0, 3).map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
const ratio = (ink: Paint, ground: Paint): number => contrast(hex(over(ink, ground)), hex(ground));

/** Fails with the names of all pairs that cannot be read. */
function expectReadable(pairs: Readonly<Record<string, readonly [ink: Paint, ground: Paint]>>, needed = READABLE): void {
  const tooWeak = Object.entries(pairs).filter(([, pair]) => ratio(...pair) < needed);
  expect(tooWeak.map(([name, pair]) => `${name} ${ratio(...pair).toFixed(2)}`)).toEqual([]);
}

const token = (name: string): Paint => from(tokens, ':root', `--${name}`);
const onGlass = (name: string): Paint => from(glass, '.lg', `--${name}`);
const WHITE = paint('#FFF');

describe('labels on filled marks', () => {
  it('are readable on every action and grade', () => {
    const fills = ['fold', 'check', 'bet-s', 'bet-m', 'bet-l', 'allin', 'best', 'good', 'inaccuracy', 'mistake', 'blunder'];
    expectReadable(Object.fromEntries(fills.map((name) => [name, [paint(inkOn(hex(token(name)), READABLE)), token(name)] as const])));
  });

  it('are readable on every button, at rest, under the mouse and pressed', () => {
    const [r, g, b, alpha] = from(kit, '.k-btn:is([data-variant="call"], [data-variant="raise"], [data-variant="allin"], [data-variant="danger"])', '--down');
    const lighter = from(kit, '.k-btn', '--down');
    const detail: Paint = [255, 255, 255, 0.93];
    for (const name of ['fold', 'call', 'raise', 'allin']) {
      const rest = token(`btn-${name}`);
      const pressed: Paint = name === 'fold' ? lighter : [r, g, b, alpha];
      const hovered: Paint = [pressed[0], pressed[1], pressed[2], pressed[3] / 2];
      for (const ground of [rest, stack(rest, hovered), stack(rest, pressed)]) expectReadable({ [name]: [WHITE, ground], [`${name}, detail`]: [detail, ground] });
    }
  });
});

describe('the page', () => {
  const page = token('bg-2'); // the lightest part of it
  const card = stack(page, token('surface'));
  const fill = stack(card, token('surface-2'));

  it('carries all tones of text', () => {
    expectReadable({
      text: [token('text'), fill],
      'text-2': [token('text-2'), page],
      'text-2 on a card': [token('text-2'), card],
      'text-3': [token('text-3'), page],
      'text-3 on a card': [token('text-3-raised'), card],
      gold: [token('gold'), card],
      warning: [token('inaccuracy'), page],
      'what is missing': [token('mistake'), page],
      better: [token('best'), card],
      worse: [token('mistake'), card],
      danger: [token('danger'), card],
      'danger button': [token('danger'), stack(card, token('danger-fill'))],
      'other segment': [token('text-2'), stack(page, token('surface-2'))],
      'chosen segment': [token('text'), stack(card, token('surface-2'), from(kit, '.k-seg-thumb', 'background'))],
      'primary button': [token('on-primary'), token('primary')],
    });
  });

  it('shows every mark of a chart', () => {
    const marks = ['fold', 'check', 'bet-s', 'bet-m', 'bet-l', 'best', 'good', 'blunder', 'data-1', 'data-2'];
    expectReadable(Object.fromEntries(marks.map((name) => [name, [token(name), card] as const])), 3);
  });
});

describe('glass', () => {
  /** How glass looks where only light of this strength lies under it. White is the worst: saturated colours are darker. */
  const lit = (light: number, through: number): Paint => {
    const level = Number(/--lg-c: calc\(([\d.]+) \//.exec(glass)?.[1]);
    return [0.96, 1, 1.08].map((tint) => tint * level + through * light).concat(1) as unknown as Paint;
  };
  const most = (css: string, selector: string): number => Number(new RegExp(`${selector.replace(/[.():]/g, '\\$&')} \\{[^}]*--lg-through: ([\\d.]+)`).exec(css)?.[1]);
  const forText = most(kit, '.lg:is(.k-tabbar, .k-sheet, .k-pop, .k-toast)');
  const scrim = 1 - from(kit, '.k-scrim', 'background')[3];

  const floating = lit(255, forText);
  const sheet = lit(255 * scrim, forText);
  const solid = onGlass('lg-solid');
  const segment = (ground: Paint): Paint => stack(ground, onGlass('groove'), from(kit, '.k-seg-thumb', 'background'));

  it('is readable over a white card: menus, popovers, toasts, the tab bar', () => {
    expectReadable({
      text: [onGlass('text'), stack(floating, onGlass('surface-2'))],
      'text-2': [onGlass('text-2'), floating],
      'text-2 under the finger': [onGlass('text-2'), stack(floating, onGlass('surface-2'))],
      'text-3': [onGlass('text-3'), floating],
      danger: [onGlass('danger'), floating],
      'text on a fill on a card': [onGlass('text'), stack(floating, onGlass('surface'), onGlass('surface-2'))],
      'chosen segment': [onGlass('text'), segment(floating)],
      'chosen segment on a card': [onGlass('text'), segment(stack(floating, onGlass('surface')))],
      'other segment': [onGlass('text-2'), stack(floating, onGlass('surface'), onGlass('groove'))],
      'current tab': [WHITE, stack(floating, from(kit, '.k-tabbar-thumb', 'background'))],
    });
  });

  it('is readable in a sheet over a dimmed page, and when it is solid', () => {
    for (const ground of [sheet, solid]) {
      const card = stack(ground, onGlass('surface'));
      expectReadable({
        'text-2': [onGlass('text-2'), card],
        'text-3': [onGlass('text-3'), card],
        'text on a fill': [onGlass('text'), stack(card, onGlass('surface-2'))],
        danger: [onGlass('danger'), card],
        'danger button': [onGlass('danger'), stack(card, token('danger-fill'))],
        'chosen segment': [onGlass('text'), segment(card)],
        ...Object.fromEntries(
          ['gold', 'good', 'warn', 'bad'].map((tone) => {
            const badge = `.k-badge[data-tone="${tone}"]`;
            return [`badge ${tone}`, [from(kit, badge, 'color'), stack(card, from(kit, badge, 'background'))] as const];
          }),
        ),
      });
    }
  });

  it('shows an icon and the text of a pill wherever they float', () => {
    expectReadable({ pill: [onGlass('text'), lit(255, most(kit, '.lg.k-pill'))] });
    expectReadable({ icon: [onGlass('text'), lit(255, most(glass, '.lg'))] }, 3);
  });
});

describe('the felt', () => {
  const cloths = [':root, [data-felt]', '[data-felt="midnight"]', '[data-felt="graphite"]', '[data-felt="bordeaux"]'].map((selector) => from(tokens, selector, '--felt-0'));

  it('carries the words beside the chips', () => {
    for (const cloth of cloths) {
      for (const selector of ['.f-word', '.f-unit', '.f-side-pots']) expectReadable({ [selector]: [from(felt, selector, 'color'), cloth] });
    }
  });

  const said = (action: string): Paint => {
    const share = Number(/\[data-tone="action"\] \{ color: color-mix\(in srgb, var\(--action\) ([\d.]+)%, #FFF\)/.exec(felt)?.[1]) / 100;
    const [r, g, b] = token(action);
    return stack(WHITE, [r, g, b, share]);
  };

  it('has plates on which every action can be read in its own colour', () => {
    for (const cloth of cloths) {
      const plate = stack(cloth, token('plate'));
      expectReadable({ name: [token('text-2'), plate], won: [token('gold'), plate] });
      for (const action of ['fold', 'check', 'bet-s', 'bet-m', 'bet-l']) expectReadable({ [action]: [said(action), plate] });
    }
  });

  it('can still be read where somebody has folded and gone dark', () => {
    const faded = (selector: string, [r, g, b]: Paint): Paint => [r, g, b, number(felt, selector, 'opacity')];
    const inPlate = '.f-body[data-folded] > .f-plate >';
    for (const cloth of cloths) {
      const plate = stack(cloth, token('plate'));
      expectReadable({
        name: [faded(`${inPlate} .f-caption`, token('text-2')), plate],
        stack: [faded(`${inPlate} *`, token('text')), plate],
        fold: [faded(`${inPlate} [data-tone="action"]`, said('fold')), plate],
        position: [from(felt, '.f-body[data-folded] > .f-badge', 'color'), from(felt, '\n.f-badge', 'background')],
      });
    }
  });
});
