import type { CSSProperties, ReactNode } from 'react';
import type { PriceBar as Price } from '@/coach/types';
import { percentSpan } from '@/coach/words';
import { formatPercent } from '@/poker/format';
import { cx } from '@/ui/kit/cx';
import './charts.css';

interface PriceBarProps {
  readonly price: Price;
  readonly className?: string;
}

/** Difference in equity from which "plays like" is worth a mark of its own. */
const TELLING = 0.05;

/** Was the price right? The tick is what the play needed, the dot is what it had. */
export function PriceBar({ price, className }: PriceBarProps) {
  if (price.kind === 'bet') {
    const { folds, foldsNeeded, equityWhenCalled } = price;
    return (
      <Track
        className={className}
        value={folds}
        needed={foldsNeeded}
        valueWord="They fold"
        neededWord="Must fold"
        freeWord="No folds needed"
        note={<>When called, you still win {formatPercent(equityWhenCalled)}</>}
      />
    );
  }
  const { had, needed, playsLike, span } = price;
  const shown = playsLike !== null && Math.abs(playsLike - had) >= TELLING ? playsLike : undefined;
  return (
    <Track
      className={className}
      value={had}
      needed={needed}
      span={span}
      ghost={shown}
      valueWord="You had"
      neededWord="Needed"
      freeWord="Nothing to pay"
      note={shown !== undefined ? <>Plays like {formatPercent(shown)} with cards still to come</> : undefined}
    />
  );
}

interface TrackProps {
  readonly value: number;
  readonly needed: number;
  readonly span?: readonly [number, number];
  readonly ghost?: number;
  readonly valueWord: string;
  readonly neededWord: string;
  /** Instead of "Needed 0%". */
  readonly freeWord: string;
  readonly note?: ReactNode;
  readonly className?: string;
}

function Track({ value, needed, span, ghost, valueWord, neededWord, freeWord, note, className }: TrackProps) {
  const isClose = span !== undefined && span[0] <= needed && needed <= span[1];
  const enough = isClose ? 'close' : value >= needed;
  const style = { '--v': value, '--need': needed, '--ghost': ghost, '--low': span?.[0], '--high': span?.[1] } as CSSProperties;
  return (
    <div className={cx('ch-price', className)} data-enough={enough} style={style}>
      <div className="ch-price-words">
        <span>
          <i className="ch-price-dot" aria-hidden="true" />
          {valueWord} <b>{span ? percentSpan(span) : formatPercent(value)}</b>
        </span>
        {needed > 0 ? (
          <span>
            <i className="ch-price-tick" aria-hidden="true" />
            {neededWord} <b>{formatPercent(needed)}</b>
          </span>
        ) : (
          <span>{freeWord}</span>
        )}
      </div>
      <div className="ch-price-track" aria-hidden="true">
        <span className="ch-price-fill" />
        {span && <span className="ch-price-span" />}
        {ghost !== undefined && <span className="ch-price-ghost" />}
        <span className="ch-price-run">
          <span className="ch-price-marker" />
        </span>
        {needed > 0 && <span className="ch-price-need" />}
      </div>
      {note && (
        <p className="ch-price-note">
          {ghost !== undefined && <i className="ch-price-ghost-key" aria-hidden="true" />}
          {note}
        </p>
      )}
    </div>
  );
}
