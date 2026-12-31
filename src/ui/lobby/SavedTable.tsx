import { formatMoney } from '@/poker/format';
import { stake } from '@/store/session';
import type { SavedSession } from '@/store/types';
import { Avatar, Button, PlayIcon } from '@/ui/kit';
import { resultAt, stakesName } from './setup';

/** How far it got: "hand 12 is waiting", "11 hands". */
function progressOf({ hands, script }: SavedSession): string {
  if (script) return `hand ${hands + 1} is waiting`;
  return hands === 0 ? 'no hand yet' : `${hands.toLocaleString('en')} ${hands === 1 ? 'hand' : 'hands'}`;
}

/** So many faces have room next to the text. Of a bigger round the last one gives way to a number. */
const FACES = 5;

interface SavedTableProps {
  readonly table: SavedSession;
  /** Another table comes first. */
  readonly isSecond: boolean;
  readonly onContinue: () => void;
}

/** The table that was left open, painted like a piece of it. */
export function SavedTable({ table, isSecond, onContinue }: SavedTableProps) {
  const { bots, setup } = table;
  const chips = stake(table);
  const result = resultAt(table);
  const faces = bots.length > FACES ? bots.slice(0, FACES - 1) : bots;
  return (
    <section className="l-saved" aria-label="Your open table">
      <div className="l-saved-head">
        <div className="l-saved-text">
          <h2>Your table</h2>
          <p>
            <span className="num">{stakesName(setup.bb)}</span> <span className="num">{progressOf(table)}</span>
          </p>
        </div>
        <div className="l-saved-people" role="img" aria-label={`With ${bots.map((bot) => bot.name).join(', ')}`}>
          {faces.map((bot) => (
            <Avatar key={bot.id} name={bot.name} colors={bot.colors} size={28} />
          ))}
          {faces.length < bots.length && <span className="l-saved-more num">+{bots.length - faces.length}</span>}
        </div>
      </div>
      <div className="l-saved-foot">
        <p className="l-saved-chips">
          <span className="num">{chips > 0 ? formatMoney(chips) : 'Out of chips'}</span>
          {chips > 0 && result !== 0 && (
            <span className="l-saved-result num" data-up={result > 0}>
              {formatMoney(result, { sign: true })}
            </span>
          )}
        </p>
        <Button variant={isSecond ? 'tonal' : 'primary'} icon={<PlayIcon size={16} />} onClick={onContinue}>
          Continue
        </Button>
      </div>
    </section>
  );
}
