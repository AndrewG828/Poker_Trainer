import { linePath, thin } from './scale';
import './charts.css';

export interface SparklineProps {
  readonly values: readonly number[];
  readonly width?: number;
  readonly height?: number;
  readonly color?: string;
  /** Read out instead of the drawing. Leave it out beside a number that says the same. */
  readonly label?: string;
  readonly className?: string;
}

/** The shape of a development, without axes. The dot is now. */
export function Sparkline({ values: all, width = 84, height = 30, color = 'var(--data-1)', label, className }: SparklineProps) {
  const values = all.filter(Number.isFinite);
  if (values.length < 2) return null;
  const pad = 4;
  const [min, max] = [Math.min(...values), Math.max(...values)];
  const points = values.map((v, i) => ({
    x: pad + (i / (values.length - 1)) * (width - 2 * pad),
    y: max > min ? height - pad - ((v - min) / (max - min)) * (height - 2 * pad) : height / 2,
  }));
  const last = points[points.length - 1];
  return (
    <svg className={className} width={width} height={height} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <path d={linePath(thin(points, width).map((i) => points[i]))} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last.x} cy={last.y} r="3.5" fill={color} />
    </svg>
  );
}
