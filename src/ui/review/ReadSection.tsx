import type { CSSProperties, ReactNode } from 'react';
import type { ReviewedDecision } from '@/coach/types';
import type { AmountUnits } from '@/poker/format';
import { formatPercent } from '@/poker/format';
import { ACTION_COLORS } from '@/ui/charts';
import { Badge, Section } from '@/ui/kit';
import { causesOf } from './causes';
import type { Cause } from './causes';
import { Swatch } from './PlayBars';
import type { Play } from './plays';
import { gainOf, realPlays, scaleOf } from './reads';
import type { RealPlay } from './reads';
import { averageStyle, formatAverage, formatAverageWithUnit } from './words';

interface ReadSectionProps {
  readonly decision: ReviewedDecision;
  readonly plays: readonly Play[];
  readonly units: AmountUnits;
}

/** What changes against the players who are really there: the advice, the number behind it, and what each play is worth then. */
export function ReadSection({ decision, plays, units }: ReadSectionProps) {
  const { facts, reads: note } = decision;
  if (!note) return null;
  const real = realPlays(decision, plays);
  const gain = gainOf(decision) ?? 0;
  return (
    <Section
      className="rv-read"
      title={`Against ${note.who}`}
      footer={
        real && (
          <>
            What each play earns against {note.who} on average, in {units.units === 'bb' ? 'big blinds' : 'dollars'}. The mark <Mark /> shows balanced play.
          </>
        )
      }
    >
      <div className="rv-read-say">
        <h3>{note.headline}</h3>
        {gain > 0 && <span className="rv-cost num">{formatAverageWithUnit(gain, units, { sign: true })}</span>}
        <p>{note.body}</p>
      </div>
      {real && (
        <div className="rv-shifts">
          <Causes causes={causesOf(decision, real)} isCrowd={facts.opponents > 1} />
          <Worth plays={real} units={units} />
        </div>
      )}
    </Section>
  );
}

/** Stands for balanced play, in the bars and in the words about them. */
const Mark = () => <i className="rv-mark" aria-hidden="true" />;

/** What these players do differently here. */
function Causes({ causes, isCrowd }: { readonly causes: readonly Cause[]; readonly isCrowd: boolean }) {
  if (causes.length === 0) return null;
  return (
    <ul>
      {causes.map((cause) => (
        <Shift key={cause.what} name={nameOf(cause, isCrowd)} was={formatPercent(cause.was)} is={formatPercent(cause.is)}>
          <Bar zero={0} at={cause.is} mark={cause.was} color="var(--data-1)" />
        </Shift>
      ))}
    </ul>
  );
}

function nameOf(cause: Cause, isCrowd: boolean): string {
  switch (cause.what) {
    case 'folds':
      return `${isCrowd ? 'All' : 'They'} fold to ${amountOf(cause.bet)}`;
    case 'called':
      return 'Win when called';
    case 'chance':
      return 'Win chance';
    case 'likes':
      return 'Plays like';
  }
}

/** "23.7", or "the all-in". */
const amountOf = ({ short }: Play): string => (short === 'All-in' ? 'the all-in' : short.replace(/^\S+ /, ''));

/** What every play earns against them, on one scale. */
function Worth({ plays, units }: { readonly plays: readonly RealPlay[]; readonly units: AmountUnits }) {
  const { from, to } = scaleOf(plays);
  const style = { sign: true, ...averageStyle(plays.flatMap(({ play, ev }) => (play.quiet ? [ev] : [play.ev, ev])), units) };
  const place = (value: number): number => (value - from) / Math.max(1, to - from);
  return (
    <ul>
      {plays.map(({ play, ev, best }) => (
        <Shift
          key={play.label}
          isBest={best}
          name={
            <>
              <Swatch colors={[play.color]} />
              {play.short}
              {play.mine && <Badge tone="strong">You</Badge>}
            </>
          }
          was={play.quiet ? null : formatAverage(play.ev, units, style)}
          is={formatAverage(ev, units, style)}
        >
          <Bar zero={place(0)} at={place(ev)} mark={play.quiet ? null : place(play.ev)} color={play.color} />
        </Shift>
      ))}
    </ul>
  );
}

interface ShiftProps {
  readonly name: ReactNode;
  /** The number in balanced play, if there is one to compare with, and against these players. */
  readonly was: string | null;
  readonly is: string;
  readonly isBest?: boolean;
  /** The bar. */
  readonly children: ReactNode;
}

function Shift({ name, was, is, isBest, children }: ShiftProps) {
  return (
    <li data-best={isBest || undefined}>
      <span className="rv-shift-name">{name}</span>
      {children}
      <span className="rv-shift-is num">{is}</span>
      {was !== null && (
        <span className="rv-shift-was num">
          <Mark />
          <span className="sr-only">, in balanced play </span>
          {was}
        </span>
      )}
    </li>
  );
}

const inside = (share: number): boolean => share >= 0 && share <= 1;

interface BarProps {
  /** Shares of the width: where the scale has its zero, where the bar ends, and where balanced play is. */
  readonly zero: number;
  readonly at: number;
  readonly mark: number | null;
  readonly color: string;
}

/** A bar from zero to the value, with a mark at the value of balanced play. What lies beyond the scale fades out at its end. */
function Bar({ zero, at, mark, color }: BarProps) {
  const end = Math.min(1, Math.max(0, at));
  return (
    <span className="rv-bar" style={{ '--zero': zero, '--from': Math.min(zero, end), '--to': Math.max(zero, end), '--mark': mark ?? 0, '--c': color } as CSSProperties} aria-hidden="true">
      <i className="rv-bar-fill" data-side={at < zero ? 'left' : undefined} data-outline={color === ACTION_COLORS.allin || undefined} data-cut={inside(at) ? undefined : at < 0 ? 'left' : 'right'} />
      {mark !== null && inside(mark) && <Mark />}
    </span>
  );
}
