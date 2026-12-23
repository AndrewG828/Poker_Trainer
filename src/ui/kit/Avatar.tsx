import { memo } from 'react';
import type { CSSProperties } from 'react';
import { inkOn } from './color';
import { cx } from './cx';

export interface AvatarProps {
  /** The first letter becomes the monogram. */
  readonly name: string;
  /** Two colours of the orb, "#RRGGBB", light and dark. */
  readonly colors: readonly [string, string];
  /** px across, without the ring. */
  readonly size?: number;
  /** Gold ring: this player is thinking. */
  readonly turn?: boolean;
  /** 0..1: how much of the thinking time is left. The gold ring shrinks with it. */
  readonly progress?: number;
  /** One or two letters in place of the first letter of the name. */
  readonly monogram?: string;
  readonly className?: string;
}

const RING = 3;
const GAP = 2;

/** A player's face: a matte orb with a letter. Purely decorative for screen readers; print the name beside it. */
export const Avatar = memo(function Avatar({ name, colors, size = 44, turn = false, progress, monogram = name.slice(0, 1).toUpperCase(), className }: AvatarProps) {
  const [light, dark] = colors;
  const box = size + 2 * (RING + GAP);
  const r = size / 2 + GAP + RING / 2;
  const length = 2 * Math.PI * r;
  const share = progress === undefined ? 1 : Math.min(1, Math.max(0, progress));
  return (
    <span
      className={cx('k-avatar', className)}
      data-turn={turn || undefined}
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * (monogram.length > 1 ? 0.36 : 0.44), color: inkOn(light), '--c0': light, '--c1': dark } as CSSProperties}
    >
      <span className="k-avatar-orb">{monogram}</span>
      <svg className="k-avatar-ring" width={box} height={box} style={{ inset: -(RING + GAP) }}>
        {turn && progress !== undefined && <circle cx={box / 2} cy={box / 2} r={r} fill="none" stroke="var(--gold)" strokeOpacity=".25" strokeWidth={RING} />}
        <circle
          cx={box / 2}
          cy={box / 2}
          r={r}
          fill="none"
          stroke="var(--gold)"
          strokeWidth={RING}
          strokeLinecap="round"
          strokeDasharray={share >= 1 ? undefined : `${share * length} ${length}`}
        />
      </svg>
    </span>
  );
});
