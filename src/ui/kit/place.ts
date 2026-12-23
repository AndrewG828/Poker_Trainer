/* place.ts : where a popover goes. Pure geometry in viewport px. */

export type PopoverAlign = 'auto' | 'start' | 'center' | 'end';

export interface Anchor {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface Placement {
  readonly left: number;
  readonly width: number;
  /** Distance from the top of the viewport when the popover opens downwards, otherwise null. */
  readonly top: number | null;
  /** Distance from the bottom of the viewport when it opens upwards, otherwise null. */
  readonly bottom: number | null;
  readonly maxHeight: number;
  /** Middle of the trigger, measured from the popover's left edge. The popover grows out of this point. */
  readonly originX: number;
}

const EDGE = 12;
const GAP = 8;
/** Room below the trigger that is always good enough. */
const ENOUGH = 280;

export function placePopover(anchor: Anchor, view: { readonly width: number; readonly height: number }, wanted: number, align: PopoverAlign = 'auto'): Placement {
  const width = Math.min(wanted, view.width - 2 * EDGE);
  const middle = (anchor.left + anchor.right) / 2;
  const auto = middle > view.width * 0.6 ? 'end' : middle < view.width * 0.4 ? 'start' : 'center';
  const side = align === 'auto' ? auto : align;
  const ideal = side === 'start' ? anchor.left : side === 'end' ? anchor.right - width : middle - width / 2;
  const left = Math.min(view.width - EDGE - width, Math.max(EDGE, ideal));

  const below = view.height - anchor.bottom - GAP - EDGE;
  const above = anchor.top - GAP - EDGE;
  const down = below >= ENOUGH || below >= above;
  return {
    left,
    width,
    top: down ? anchor.bottom + GAP : null,
    bottom: down ? null : view.height - anchor.top + GAP,
    maxHeight: Math.max(120, down ? below : above),
    originX: Math.min(width - 16, Math.max(16, middle - left)),
  };
}
