/* sheetDrag.ts : moving a bottom sheet with the finger. The sheet follows through two custom properties,
   --drag (pushed down) and --stretch (pulled up), so React does not render while the finger moves. */
import { WIDE } from './hooks';

export interface Release {
  /** px moved since the touch began, down is positive. */
  readonly dy: number;
  /** px per ms, down is positive. */
  readonly velocity: number;
}

export type Settled = 'stay' | 'grow' | 'shrink' | 'close';

/** Where a sheet goes when it is let go. A quick flick counts as far as it would have carried on for 180ms. */
export function settle({ dy, velocity }: Release, height: number, canGrow: boolean, canShrink: boolean): Settled {
  const reach = dy + velocity * 180;
  if (reach < -48) return canGrow ? 'grow' : 'stay';
  if (canShrink && reach > 64 && reach < height * 0.6) return 'shrink';
  return reach > Math.max(110, height * 0.33) ? 'close' : 'stay';
}

interface Sample {
  readonly y: number;
  readonly t: number;
}

/** Movements older than this say nothing about how the finger left the screen. */
const RECENT_MS = 100;

/** Speed at the moment of letting go, in px per ms. A finger that has come to rest first has none. */
export function releaseVelocity(samples: readonly Sample[], releasedAt: number): number {
  const recent = samples.filter(({ t }) => releasedAt - t <= RECENT_MS);
  const [first, last] = [recent[0], recent.at(-1)];
  return first && last && last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0;
}

/** How far a press may slip before it is a drag. A press on a button gets more room, or a shaky tap would do nothing. */
const SLOP = 4;
const SLOP_ON_CONTROL = 12;

export interface SheetDragOptions {
  /** The scrolling part. Dragging starts there only where scrolling has nothing to do. */
  readonly body: HTMLElement;
  readonly head: HTMLElement;
  readonly canGrow: () => boolean;
  readonly onRelease: (release: Release) => void;
}

export function dragSheet(sheet: HTMLElement, { body, head, canGrow, onRelease }: SheetDragOptions): () => void {
  let origin = 0;
  let samples: Sample[] = [];

  const begin = (y: number, t: number) => {
    origin = y;
    samples = [{ y, t }];
    sheet.dataset.dragging = '';
  };
  const follow = (y: number, t: number) => {
    samples = [...samples.slice(-5), { y, t }];
    const up = Math.max(0, origin - y);
    sheet.style.setProperty('--drag', `${Math.max(0, y - origin)}px`);
    sheet.style.setProperty('--stretch', `${canGrow() ? up : up / (1 + up * 0.03)}px`); // rubber band at the top
  };
  const finish = (t: number, cancelled: boolean) => {
    delete sheet.dataset.dragging;
    sheet.style.removeProperty('--drag');
    sheet.style.removeProperty('--stretch');
    const last = samples.at(-1);
    if (last && !cancelled) onRelease({ dy: last.y - origin, velocity: releaseVelocity(samples, t) });
  };

  /* The head reacts to mouse and finger. It takes the pointer only after a few px, so its buttons keep working. */
  let press: { id: number; y: number; slop: number; dragging: boolean } | null = null;
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || press?.dragging || matchMedia(WIDE).matches) return;
    const onControl = (e.target as Element).closest('button, a, input, [role=slider]');
    press = { id: e.pointerId, y: e.clientY, slop: onControl ? SLOP_ON_CONTROL : SLOP, dragging: false };
  };
  const onMove = (e: PointerEvent) => {
    if (press?.id !== e.pointerId) return;
    if (!press.dragging) {
      if (!(e.buttons & 1)) press = null; // let go outside, where nobody told us
      if (!press || Math.abs(e.clientY - press.y) < press.slop) return;
      press.dragging = true;
      head.setPointerCapture(e.pointerId);
      begin(e.clientY, e.timeStamp);
    }
    follow(e.clientY, e.timeStamp);
  };
  const onUp = (e: PointerEvent) => {
    if (press?.id !== e.pointerId) return;
    if (press.dragging) finish(e.timeStamp, e.type === 'pointercancel');
    press = null;
  };

  /* In the body the browser owns the finger. The first touchmove decides: once it is let through, iOS scrolls
     and later calls of preventDefault do nothing. */
  let touch: { id: number; x: number; y: number; mode: 'undecided' | 'sheet' | 'scroll' } | null = null;
  const onTouchStart = (e: TouchEvent) => {
    const finger = e.touches[0];
    const elsewhere = (e.target as Element).closest('[data-own-drag]');
    touch = finger && e.touches.length === 1 && !elsewhere && !matchMedia(WIDE).matches ? { id: finger.identifier, x: finger.clientX, y: finger.clientY, mode: 'undecided' } : null;
  };
  const onTouchMove = (e: TouchEvent) => {
    const finger = [...e.touches].find((f) => f.identifier === touch?.id);
    if (!touch || !finger) return;
    if (touch.mode === 'undecided') {
      const dx = finger.clientX - touch.x;
      const dy = finger.clientY - touch.y;
      if (!dx && !dy) return;
      const vertical = Math.abs(dy) > Math.abs(dx);
      touch.mode = vertical && (dy < 0 ? canGrow() : body.scrollTop <= 0) ? 'sheet' : 'scroll';
      if (touch.mode === 'sheet') begin(finger.clientY, e.timeStamp);
    }
    if (touch.mode !== 'sheet') return;
    if (e.cancelable) e.preventDefault();
    follow(finger.clientY, e.timeStamp);
  };
  const onTouchEnd = (e: TouchEvent) => {
    if (touch?.mode === 'sheet') finish(e.timeStamp, e.type === 'touchcancel');
    touch = null;
  };

  head.addEventListener('pointerdown', onDown);
  head.addEventListener('pointermove', onMove);
  head.addEventListener('pointerup', onUp);
  head.addEventListener('pointercancel', onUp);
  body.addEventListener('touchstart', onTouchStart, { passive: true });
  body.addEventListener('touchmove', onTouchMove, { passive: false });
  body.addEventListener('touchend', onTouchEnd);
  body.addEventListener('touchcancel', onTouchEnd);
  return () => {
    head.removeEventListener('pointerdown', onDown);
    head.removeEventListener('pointermove', onMove);
    head.removeEventListener('pointerup', onUp);
    head.removeEventListener('pointercancel', onUp);
    body.removeEventListener('touchstart', onTouchStart);
    body.removeEventListener('touchmove', onTouchMove);
    body.removeEventListener('touchend', onTouchEnd);
    body.removeEventListener('touchcancel', onTouchEnd);
  };
}
