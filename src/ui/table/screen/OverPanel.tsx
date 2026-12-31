import { useState } from 'react';
import type { ReviewedDecision } from '@/coach/types';
import { formatBb, formatMoney, type AmountUnits } from '@/poker/format';
import type { Cents } from '@/poker/types';
import { bankroll } from '@/store/bankroll';
import { useStore } from '@/store/createStore';
import { ComeBack } from './ComeBack';
import type { OverDock } from './dockModel';
import { DockButton, useTimerStyle } from './DockButton';
import { NEXT_HAND_MS, useGuard, type Guard } from './guard';
import { MainRow } from './MainRow';
import { Marks } from './Marks';
import type { Onward } from './onward';
import { useCommands } from './useCommands';

export interface OverPanelProps {
  readonly dock: OverDock;
  readonly units: AmountUnits;
  readonly isPractice: boolean;
  /** The player has asked for the review, and it is not there yet. */
  readonly isWaiting: boolean;
  /** The next hand is dealt by itself after this many ms. */
  readonly autoNext: number | undefined;
  /** At a table with friends the next hand comes then at the latest, as `performance.now()`. */
  readonly dealtAt?: number | null;
  /** Opens the review, or closes it. */
  readonly onReview: () => void;
  readonly onDecision: (decision: ReviewedDecision) => void;
  readonly onNext: () => void;
  /** At a table with friends: deals although somebody is not ready, and says that the player is there again. */
  readonly onDeal?: () => void;
  readonly onBack?: () => void;
  readonly onEndPractice: () => void;
  readonly onRebuy: () => void;
  readonly onLeave: () => void;
}

/** After a hand: what the coach thinks of each decision, and the way on. */
export function OverPanel({ dock, units, isPractice, isWaiting, autoNext, dealtAt, onReview, onDecision, onNext, onDeal, onBack, onEndPractice, onRebuy, onLeave }: OverPanelProps) {
  const { marks, isReviewing, rebuy, onward } = dock;
  const hasNext = rebuy === null;
  const goOn = onward?.kind === 'wait' ? null : onward?.kind === 'away' ? onBack : hasNext ? onNext : isPractice ? onEndPractice : null;
  const guard = useGuard(onward?.kind === 'wait' && onward.canHurry ? 'hurry' : onward?.kind);
  const light = useLight(dealtAt ?? null);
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
            {onward && onward.kind !== 'next' ? (
              <Together onward={onward} light={light} guard={guard} onDeal={onDeal} onBack={onBack} />
            ) : (
              hasNext && (
                <DockButton size="lg" variant="primary" className={isPractice ? 'dock-half' : 'dock-rest'} shortcut="Space" guard={guard} wait={NEXT_HAND_MS} timer={autoNext ?? light?.ms} onPress={onNext}>
                  Next hand
                </DockButton>
              )
            )}
          </>
        )}
      </MainRow>
    </>
  );
}

interface TogetherProps extends Pick<OverPanelProps, 'onDeal' | 'onBack'> {
  readonly onward: Exclude<Onward, { kind: 'next' }>;
  readonly light: Light | null;
  readonly guard: Guard;
}

/** In the place of "Next hand" once the player has pressed it, or has let a turn pass. The light runs out until the hand is dealt all the same. */
function Together({ onward, light, guard, onDeal, onBack }: TogetherProps) {
  if (onward.kind === 'away') return <ComeBack guard={guard} onBack={onBack} className="dock-rest" />;
  if (onward.canHurry) {
    return (
      <DockButton size="lg" className="dock-rest" detail={onward.words} timer={light?.ms} timerFrom={light?.from} guard={guard} wait={NEXT_HAND_MS} onPress={() => onDeal?.()}>
        Deal now
      </DockButton>
    );
  }
  return <Waiting words={onward.words} light={light} />;
}

function Waiting({ words, light }: { readonly words: string; readonly light: Light | null }) {
  const style = useTimerStyle(light?.ms, light?.from);
  return (
    <p className="dock-rest dock-none dock-wait" data-timer={style && ''} style={style}>
      <span>{words}</span>
    </p>
  );
}

interface Light {
  readonly from: number;
  readonly ms: number;
}

/** With every message the time of the next hand is told anew, and never quite the same. */
const SAME_MS = 1500;

/** The time until then as a light that runs out once, however often it is told. */
function useLight(at: number | null): Light | null {
  const [light, setLight] = useState<Light | null>(null);
  if (at === null) {
    if (light) setLight(null);
  } else if (!light || Math.abs(light.from + light.ms - at) > SAME_MS) {
    const from = performance.now();
    setLight({ from, ms: Math.max(1, Math.round(at - from)) });
  }
  return light;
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
