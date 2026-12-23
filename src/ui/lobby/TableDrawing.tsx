import type { CSSProperties, PointerEvent, ReactNode } from 'react';
import { PlusIcon } from '@/ui/kit';
import { cx } from '@/ui/kit/cx';
import { PLACES } from './seats';

interface TableDrawingProps {
  /** Chairs with somebody in them, without the player's own. */
  readonly taken: readonly number[];
  /** Two colours for each chair but the first: who might sit there. */
  readonly colors: readonly (readonly [string, string])[];
  /** Chairs that are free can be filled. Off: they are left out. */
  readonly showsFree?: boolean;
  /** Written on the felt. */
  readonly children?: ReactNode;
  readonly className?: string;
  readonly onPointerDown?: (e: PointerEvent<HTMLDivElement>) => void;
  readonly onPointerMove?: (e: PointerEvent<HTMLDivElement>) => void;
  readonly onPointerUp?: (e: PointerEvent<HTMLDivElement>) => void;
  readonly onPointerCancel?: (e: PointerEvent<HTMLDivElement>) => void;
}

/** A small poker table from above, in the player's own felt. A picture only: whoever uses it says in words what it shows. */
export function TableDrawing({ taken, colors, showsFree = false, children, className, ...events }: TableDrawingProps) {
  return (
    <div className={cx('l-table', className)} aria-hidden="true" {...events}>
      <div className="l-felt">{children}</div>
      {PLACES.map(({ x, y }, chair) => {
        const place = { left: `${x}%`, top: `${y}%` };
        if (chair === 0) {
          return (
            <span key={chair} className="l-chair l-chair-own" style={place}>
              You
            </span>
          );
        }
        const [light, dark] = colors[chair - 1];
        return (
          <span
            key={chair}
            className="l-chair"
            data-chair={chair}
            data-taken={taken.includes(chair) || undefined}
            style={{ ...place, '--seat': chair, '--c0': light, '--c1': dark } as CSSProperties}
          >
            {showsFree && (
              <span className="l-chair-free">
                <PlusIcon size={14} />
              </span>
            )}
            <span className="l-chair-person">
              <Person />
            </span>
          </span>
        );
      })}
    </div>
  );
}

const Person = () => (
  <svg viewBox="0 0 40 40">
    <circle cx="20" cy="15.2" r="5.7" />
    <path d="M8.6 33.4c.6-6.9 5.2-10.6 11.4-10.6s10.8 3.7 11.4 10.6A17.6 17.6 0 0 1 20 37.6a17.6 17.6 0 0 1-11.4-4.2Z" />
  </svg>
);
