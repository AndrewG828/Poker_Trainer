import type { ReactNode } from 'react';

const PETALS = [1, 0.86, 0.72, 0.58, 0.46, 0.35, 0.26, 0.18];

/** Waiting without a known end. */
export function Spinner({ size = 24, label }: { readonly size?: number; readonly label?: string }) {
  return (
    <span className="k-spinner" role={label ? 'status' : undefined}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        {PETALS.map((opacity, i) => (
          <rect key={i} x="10.9" y="2.4" width="2.2" height="6" rx="1.1" opacity={opacity} transform={`rotate(${-45 * i} 12 12)`} />
        ))}
      </svg>
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

export interface ProgressRingProps {
  /** 0..1 */
  readonly value: number;
  readonly size?: number;
  readonly stroke?: number;
  readonly color?: string;
  readonly track?: string;
  /** Read out instead of the drawing. Leave it out when the number stands beside the ring. */
  readonly label?: string;
  /** Shown in the middle. */
  readonly children?: ReactNode;
}

export function ProgressRing({ value, size = 44, stroke = 4, color = 'var(--text)', track = 'var(--surface-3)', label, children }: ProgressRingProps) {
  const share = Math.min(1, Math.max(0, value));
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const circle = { cx: size / 2, cy: size / 2, r, fill: 'none', strokeWidth: stroke };
  return (
    <span
      className="k-ring"
      style={{ width: size, height: size }}
      role={label ? 'progressbar' : undefined}
      aria-label={label}
      aria-valuenow={label ? Math.round(share * 100) : undefined}
    >
      <svg width={size} height={size} aria-hidden="true">
        <circle {...circle} stroke={track} />
        {/* A round cap would leave a dot at zero. */}
        {share > 0 && <circle {...circle} className="k-ring-value" stroke={color} strokeLinecap="round" strokeDasharray={`${share * length} ${length}`} />}
      </svg>
      {children !== undefined && <span className="k-ring-center">{children}</span>}
    </span>
  );
}
