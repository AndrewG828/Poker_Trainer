import { inkOn, READABLE } from '@/ui/kit/color';
import { cx } from '@/ui/kit/cx';
import { ACTION_COLORS } from './palette';
import type { ChartAction } from './palette';
import { formatMix, mixPercents } from './percents';
import './charts.css';

export interface StrategyShare extends ChartAction {
  /** 0..1. All shares of a mix add up to 1. */
  readonly share: number;
}

export interface StrategyBarProps {
  /** Most aggressive first, as in the range grids. */
  readonly mix: readonly StrategyShare[];
  /** Index of what the player did. It is outlined, even if balanced play never does it. */
  readonly chosen?: number | null;
  /** md is 28px high and prints the shares inside, sm is a quiet 8px strip. */
  readonly size?: 'md' | 'sm';
  /** Names under the bar. Default: with md only. */
  readonly legend?: boolean;
  readonly className?: string;
}

/** How often balanced play takes each action, as one stacked bar. */
export function StrategyBar({ mix, chosen = null, size = 'md', legend = size === 'md', className }: StrategyBarProps) {
  const shares = mix.map(({ share }) => share);
  const [texts, percents] = [formatMix(shares), mixPercents(shares)];
  // What rounds to nothing would be thinner than a hair.
  const shown = mix.map((part, i) => ({ ...part, text: texts[i], mine: i === chosen })).filter(({ mine }, i) => mine || percents[i] > 0);
  if (shown.length === 0) return null;
  const spoken = shown.map(({ label, text, mine }) => `${label} ${text}${mine ? ', your play' : ''}`).join('; ');
  return (
    <div className={cx('ch-mix', className)}>
      <div className="ch-mix-bar" data-size={size} role="img" aria-label={spoken}>
        {shown.map(({ label, color, share, text, mine }) => (
          <span
            key={label}
            className="ch-mix-part"
            data-chosen={mine || undefined}
            data-outline={color === ACTION_COLORS.allin || undefined}
            style={{ flexGrow: Math.max(share, 0.001), background: color, color: inkOn(color, READABLE) }}
          >
            {size === 'md' && <b>{text}</b>}
          </span>
        ))}
      </div>
      {legend && (
        <ul className="ch-legend" aria-hidden="true">
          {shown.map(({ label, color, text, mine }) => (
            <li key={label} data-chosen={mine || undefined}>
              <i data-outline={color === ACTION_COLORS.allin || undefined} style={{ background: color }} />
              {label}
              <b>{text}</b>
              {mine && <em>you</em>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
