/* glassEffects.ts : engine gate, lens maps, touch flex, frame governor. The material itself is in styles/glass.css. */
import { prefersStill } from './motion';

/* ---- 1. engine gate ----
   backdrop-filter:url() PARSES in Safari and Firefox but does not paint, and in Safari one
   url() drops the whole chain. CSS.supports() therefore says yes and must not be the gate.
   userAgentData exists only in Chromium and only on https/localhost. Every iOS browser is
   WebKit and has no userAgentData, so iPhone always takes the plain path. */
type UAData = { brands?: { brand: string }[] };
export function canLens(): boolean {
  if (typeof document === 'undefined') return false;
  const ua = (navigator as Navigator & { userAgentData?: UAData }).userAgentData;
  return !!ua?.brands?.some((b) => b.brand === 'Chromium') && CSS.supports('backdrop-filter', 'url(#a)');
}

if (typeof document !== 'undefined' && typeof CSS !== 'undefined' && !CSS.supports('backdrop-filter', 'blur(1px)')) {
  document.documentElement.classList.add('lg-legacy');
}

/* ---- 2. optics: iOS 27 regular glass = 20px bevel, 60px pull, both limited by size ---- */
export function optics(w: number, h: number): { bevel: number; pull: number } {
  const half = Math.min(w, h) / 2;
  return { bevel: Math.min(20, half / 2), pull: Math.min(60, half) };
}

/* ---- 3. displacement map for a rounded rect of any size ----
   R/G hold the x/y shift around 128. Only the bevel band is non-neutral. The profile is a
   quarter circle: zero slope where it meets the flat face, maximum at the silhouette. */
const MAPS = new Map<string, string>();
function lensMap(w: number, h: number, r: number, bevel: number, q = 0.75): string {
  const key = [w, h, r, bevel, q].join();
  const hit = MAPS.get(key);
  if (hit) return hit;
  const W = Math.max(2, Math.round(w * q));
  const H = Math.max(2, Math.round(h * q));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d', { willReadFrequently: true }); // CPU canvas: toDataURL stays ~1ms
  if (!g) return '';
  const img = g.createImageData(W, H);
  const d = img.data;
  const rr = Math.min(r, w / 2, h / 2);
  const hx = w / 2 - rr;
  const hy = h / 2 - rr;
  for (let j = 0, o = 0; j < H; j++) {
    for (let i = 0; i < W; i++, o += 4) {
      const x = ((i + 0.5) / W) * w - w / 2;
      const y = ((j + 0.5) / H) * h - h / 2;
      const qx = Math.abs(x) - hx; // position relative to the corner centre
      const qy = Math.abs(y) - hy;
      let nx = 0; // outward normal
      let ny = 0;
      let depth: number; // distance inside the edge
      if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy);
        depth = rr - l;
        nx = qx / l;
        ny = qy / l;
      } else if (qx > qy) {
        depth = rr - qx;
        nx = 1;
      } else {
        depth = rr - qy;
        ny = 1;
      }
      const t = 1 - Math.min(Math.max(depth, 0) / bevel, 1);
      const m = 127 * (1 - Math.sqrt(1 - t * t));
      d[o] = 128 - Math.sign(x) * nx * m; // sample from further INSIDE
      d[o + 1] = 128 - Math.sign(y) * ny * m;
      d[o + 2] = 128;
      d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const url = canvas.toDataURL();
  const oldest = MAPS.keys().next().value;
  if (MAPS.size > 64 && oldest !== undefined) MAPS.delete(oldest);
  MAPS.set(key, url);
  return url;
}

/* ---- 4. one <filter> per glass element ---- */
const NS = 'http://www.w3.org/2000/svg';
let host: SVGSVGElement | null = null;
let seq = 0;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, at: Record<string, string | number>): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const k in at) e.setAttribute(k, String(at[k]));
  return e;
}

function filterHost(): SVGSVGElement {
  if (!host) {
    host = svg('svg', { width: 0, height: 0, 'aria-hidden': 'true' });
    host.style.cssText = 'position:absolute;pointer-events:none'; // display:none would disable the filters
    document.body.append(host);
  }
  return host;
}

function lens(el: HTMLElement): () => void {
  const id = `lg-lens-${++seq}`;
  const filter = svg('filter', { id, x: 0, y: 0, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' });
  const image = svg('feImage', { x: 0, y: 0, preserveAspectRatio: 'none', result: 'm' });
  const shift = svg('feDisplacementMap', { in: 'SourceGraphic', in2: 'm', xChannelSelector: 'R', yChannelSelector: 'G' });
  filter.append(image, shift);
  filterHost().append(filter);

  let timer = 0;
  let lw = 0;
  let lh = 0;
  const build = () => {
    const w = Math.round(el.offsetWidth); // whole pixels: fractions give moire
    const h = Math.round(el.offsetHeight);
    if (w < 8 || h < 8) return;
    const r = parseFloat(getComputedStyle(el).getPropertyValue('--lg-r')) || 26;
    const o = optics(w, h);
    for (const n of [filter, image]) {
      n.setAttribute('width', String(w));
      n.setAttribute('height', String(h));
    }
    image.setAttribute('href', lensMap(w, h, Math.min(r, w / 2, h / 2), o.bevel));
    shift.setAttribute('scale', String((o.pull * 255) / 127));
    el.style.setProperty('--lg-lens', `url(#${id})`);
  };
  const ro = new ResizeObserver(() => {
    if (el.offsetWidth === lw && el.offsetHeight === lh) return;
    const first = !lw;
    lw = el.offsetWidth;
    lh = el.offsetHeight;
    if (first) return build();
    el.style.setProperty('--lg-lens', ' '); // plain blur while the size animates
    clearTimeout(timer);
    timer = window.setTimeout(build, 120);
  });
  ro.observe(el);
  return () => {
    ro.disconnect();
    clearTimeout(timer);
    filter.remove();
    el.style.removeProperty('--lg-lens');
  };
}

/* ---- 5. press: light under the finger, 5% growth, lean and stretch after a drag ----
   Springs live in CSS: rAF is held near 60fps on iPhone, compositor transforms are not. */
function press(el: HTMLElement, flex: boolean): () => void {
  el.setAttribute(flex ? 'data-press' : 'data-light', '');
  let id = -1;
  let x0 = 0;
  let y0 = 0;
  let w = 1;
  let h = 1;
  let grow = 1;
  let box = new DOMRect();

  const light = (e: PointerEvent) => {
    el.style.setProperty('--px', `${(((e.clientX - box.left) / box.width) * w).toFixed(1)}px`);
    el.style.setProperty('--py', `${(((e.clientY - box.top) / box.height) * h).toFixed(1)}px`);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    light(e);
    if (!flex || prefersStill()) return;
    const mx = e.clientX - x0;
    const my = e.clientY - y0;
    const g = 0.5 / (1 + 0.08 * Math.hypot(mx, my)); // rubber band
    const rx = Math.abs(mx * g) / w;
    const ry = Math.abs(my * g) / h;
    const k = Math.sqrt((1 + Math.hypot(rx, ry) / 2) / ((1 + rx) * (1 + ry)));
    el.style.translate = `${(mx * g).toFixed(2)}px ${(my * g).toFixed(2)}px`;
    el.style.scale = `${(grow * (1 + rx) * k).toFixed(4)} ${(grow * (1 + ry) * k).toFixed(4)}`; // longer along the drag, thinner across
  };
  const stop = () => {
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', up);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = -1;
    el.removeAttribute('data-pressed');
    el.style.translate = ''; // CSS springs back
    el.style.scale = '';
    stop();
  };
  const down = (e: PointerEvent) => {
    if (id !== -1 || e.button || el.matches(':disabled,[aria-disabled=true]')) return;
    id = e.pointerId;
    x0 = e.clientX;
    y0 = e.clientY;
    box = el.getBoundingClientRect();
    w = el.offsetWidth;
    h = el.offsetHeight;
    grow = 1 + Math.min(0.05, 10 / w); // 5%, never more than 10px wider
    el.style.setProperty('--lg-grow', grow.toFixed(4));
    el.style.setProperty('--reach', `${Math.max(64, Math.min(w, h)) * 1.5}px`);
    light(e);
    el.setAttribute('data-pressed', '');
    addEventListener('pointermove', move, { passive: true });
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  };
  el.addEventListener('pointerdown', down);
  return () => {
    el.removeEventListener('pointerdown', down);
    stop();
    for (const a of ['data-press', 'data-light', 'data-pressed']) el.removeAttribute(a);
  };
}

/* ---- 6. API: call once per glass element, for example from a React ref callback ---- */
export interface GlassOptions {
  /** true: grows, leans and lights up under the finger. "light": only lights up, for panels and bars. */
  interactive?: boolean | 'light';
  /** Edge refraction where the engine can do it (Chromium). Default true. */
  lens?: boolean;
}

export function attachGlass(el: HTMLElement, { interactive = false, lens: refract = true }: GlassOptions = {}): () => void {
  const off: (() => void)[] = [];
  if (refract && !lensTooSlow && canLens()) {
    document.documentElement.classList.add('lg-lens');
    off.push(lens(el));
  }
  if (interactive) off.push(press(el, interactive === true));
  return () => off.forEach((f) => f());
}

/* ---- 7. frame governor: turns the Chromium lens off on a device that cannot keep up ----
   A steady 33ms is Low Power Mode, not jank, so slow is measured against the median. Two bad windows in a
   row are needed, because loading the engine makes one bad window on any machine. It never touches the blur:
   that is the design, and the player has a "solid" switch. */
let lensTooSlow = false; // for the rest of the visit: glass that mounts later must not switch the lens on again

export function governLens(): () => void {
  if (!canLens()) return () => {};
  const root = document.documentElement;
  let raf = 0;
  let last = 0;
  let bad = 0;
  let clean = 0;
  let deltas: number[] = [];
  const tick = (t: number) => {
    if (last && document.visibilityState === 'visible' && t - last < 250) deltas.push(t - last);
    last = t;
    if (deltas.length === 90) {
      const sorted = deltas.sort((a, b) => a - b);
      const median = sorted[45];
      const p90 = sorted[81];
      deltas = [];
      const slow = p90 > Math.max(24, median * 1.8) || median > 40;
      bad = slow ? bad + 1 : 0;
      clean = slow ? 0 : clean + 1;
      if (bad === 2) {
        lensTooSlow = true;
        root.classList.remove('lg-lens');
        return;
      }
      if (clean === 20) return;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
