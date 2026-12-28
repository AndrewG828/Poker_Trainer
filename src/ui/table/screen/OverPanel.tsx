import type { ReviewedDecision } from '@/coach/types';
import { formatBb, formatMoney, type AmountUnits } from '@/poker/format';
import type { Cents } from '@/poker/types';
import { bankroll } from '@/store/bankroll';
import { useStore } from '@/store/createStore';
import type { OverDock } from './dockModel';
import { DockButton } from './DockButton';
import { NEXT_HAND_MS, useGuard, type Guard } from './guard';
import { MainRow } from './MainRow';
import { Marks } from './Marks';
import { useCommands } from './useCommands';

export interface OverPanelProps {
  readonly dock: OverDock;
  readonly units: AmountUnits;
  readonly isPractice: boolean;
  /** The player has asked for the review, and it is not there yet. */
  readonly isWaiting: boolean;
  /** The next hand is dealt by itself after this many ms. */
  readonly autoNext: number | undefined;
  /** Opens the review, or closes it. */
  readonly onReview: () => void;
  readonly onDecision: (decision: ReviewedDecision) => void;
  readonly onNext: () => void;
  readonly onEndPractice: () => void;
  readonly onRebuy: () => void;
  readonly onLeave: () => void;
}

/** After a hand: what the coach thinks of each decision, and the way on. */
export function OverPanel({ dock, units, isPractice, isWaiting, autoNext, onReview, onDecision, onNext, onEndPractice, onRebuy, onLeave }: OverPanelProps) {
  const { marks, isReviewing, rebuy } = dock;
  const hasNext = rebuy === null;
  const goOn = hasNext ? onNext : isPractice ? onEndPractice : null;
  const guard = useGuard();
  const canReview = isReviewing || marks.some(({ decision }) => decision);
  useCommands((command, pressedAt) => {
    if (command.do === 'review' && canReview && guard.lets(pressedAt)) onReview();
    else if (command.do === 'next' && goOn && guard.lets(pressedAt, NEXT_HAND_MS)) goOn();
    else return false;
    return true;
  });
  return (
    <>
      <Marks marks={marks} units={units} isReviewing={isReviewing} guard={guard} onDecision={onDecision} />
      <MainRow label="What next">
        {rebuy !== null && !isPractice ? (
          <BuyIn price={rebuy} bb={units.bb} guard={guard} onRebuy={onRebuy} onLeave={onLeave} />
        ) : (
          <>
            {isPractice ? (
              <DockButton size="lg" variant={hasNext ? undefined : 'primary'} className={hasNext ? 'dock-half' : 'dock-wide'} shortcut={hasNext ? undefined : 'Space'} guard={guard} onPress={onEndPractice}>
                Back to the hand
              </DockButton>
            ) : (
              <DockButton size="lg" className="dock-1" shortcut="V" loading={isWaiting} disabled={!canReview} guard={guard} onPress={onReview}>
                Review
              </DockButton>
            )}
            {hasNext && (
              <DockButton size="lg" variant="primary" className={isPractice ? 'dock-half' : 'dock-rest'} shortcut="Space" guard={guard} wait={NEXT_HAND_MS} timer={autoNext} onPress={onNext}>
                Next hand
              </DockButton>
            )}
          </>
        )}
      </MainRow>
    </>
  );
}

interface BuyInProps extends Pick<OverPanelProps, 'onRebuy' | 'onLeave'> {
  readonly price: Cents;
  readonly bb: Cents;
  readonly guard: Guard;
}

/** Out of chips: new ones, if there is still enough in the bank. */
function BuyIn({ price, bb, guard, onRebuy, onLeave }: BuyInProps) {
  const { balance } = useStore(bankroll);
  const isPossible = balance >= price;
  return (
    <>
      <DockButton size="lg" variant={isPossible ? 'tonal' : 'primary'} className="dock-1" guard={guard} wait={NEXT_HAND_MS} onPress={onLeave}>
        Leave
      </DockButton>
      {isPossible ? (
        <DockButton size="lg" variant="primary" className="dock-rest" amount={formatMoney(price)} detail={`${formatBb(price, bb)} bb`} guard={guard} wait={NEXT_HAND_MS} onPress={onRebuy}>
          Buy in again for
        </DockButton>
      ) : (
        <p className="dock-rest dock-short">
          A new buy-in is {formatMoney(price)}, and you have {formatMoney(balance)}
        </p>
      )}
    </>
  );
}
