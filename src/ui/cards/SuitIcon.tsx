import type { CSSProperties } from 'react';
import { SUIT_PATHS } from '@/ui/kit/icons';
import type { SuitKey } from './geometry';
import './cards.css';

export interface SuitIconProps {
  readonly suit: SuitKey;
  readonly size?: number;
  /** dark: lightened for text on a dark background. card: the colours on a white face. current: the text colour. */
  readonly tone?: 'dark' | 'card' | 'current';
  readonly className?: string;
}

/** A suit symbol as a drawing. Never type suits as characters: iOS may show an emoji. */
export function SuitIcon({ suit, size = 16, tone = 'dark', className }: SuitIconProps) {
  const color = { dark: `var(--suit-lit-${suit})`, card: `var(--suit-${suit})`, current: 'currentColor' }[tone];
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ fill: color } as CSSProperties}>
      <path d={SUIT_PATHS[suit]} />
    </svg>
  );
}
