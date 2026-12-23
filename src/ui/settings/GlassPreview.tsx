import { useRef } from 'react';
import type { PointerEvent } from 'react';
import { CardTile } from '@/ui/cards';
import { parseCards } from '@/poker/cards';
import { ChipIcon, Glass } from '@/ui/kit';

const TILES = parseCards('Ah Qd Tc 7s');
const CHIPS = ['red', 'blue', 'gold', 'green', 'wine'];

/** px that always stay free between the glass and the edge of the picture. */
const MARGIN = 8;

interface Held {
  readonly id: number;
  /** From the finger to where the glass lies. */
  readonly dx: number;
  readonly dy: number;
  /** How far the glass can go from its place in the middle. */
  readonly rangeX: number;
  readonly rangeY: number;
}

const within = (value: number, range: number) => Math.max(-range, Math.min(range, value));

/**
 * The glass as it is set right now, over something colourful, because only there one can see the difference.
 * It can be pushed around. This is the one place where glass lies inside a sheet: over a picture of its own.
 */
export function GlassPreview() {
  const at = useRef({ x: 0, y: 0 });
  const held = useRef<Held | null>(null);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const picture = e.currentTarget.parentElement;
    if (e.button !== 0 || !picture) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    held.current = {
      id: e.pointerId,
      dx: at.current.x - e.clientX,
      dy: at.current.y - e.clientY,
      rangeX: (picture.clientWidth - e.currentTarget.offsetWidth) / 2 - MARGIN,
      rangeY: (picture.clientHeight - e.currentTarget.offsetHeight) / 2 - MARGIN,
    };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const hold = held.current;
    if (hold?.id !== e.pointerId) return;
    const x = within(e.clientX + hold.dx, hold.rangeX);
    const y = within(e.clientY + hold.dy, hold.rangeY);
    at.current = { x, y };
    e.currentTarget.style.translate = `${x}px ${y}px`;
  };
  const release = () => {
    held.current = null;
  };

  return (
    <div className="s-photo" aria-hidden="true">
      {CHIPS.map((colour) => (
        <span key={colour} className="s-chip" data-colour={colour} />
      ))}
      {TILES.map((card) => (
        <CardTile key={card} card={card} width={30} decorative />
      ))}
      <Glass
        size="bar"
        capsule
        className="s-photo-glass"
        data-own-drag=""
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <ChipIcon />
        <span className="s-photo-text">
          <strong>Pot 24.5 bb</strong>
          <span>Push me around</span>
        </span>
      </Glass>
    </div>
  );
}
