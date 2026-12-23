import { useLayoutEffect, useRef } from 'react';
import type { MouseEvent } from 'react';
import type { ChartNode } from '@/brain/types';
import { formatPercent } from '@/poker/format';
import { useHapticTap } from '@/game/haptics';
import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { Button, type ButtonProps } from '@/ui/kit';
import { betsAfter, lastOf, potAfter } from '../line';
import { size } from '../words';
import type { Deal } from './deal';
import { freeKeys } from './useKeys';

export interface DockProps {
  readonly deal: Deal;
  readonly isAnswered: boolean;
  readonly onAnswer: (choice: number) => void;
  readonly onNext: () => void;
  readonly onRange: () => void;
}

/** A tap that was meant for what was here a moment ago must not hit what is here now. */
const SETTLE_MS = 300;

/** The buttons under the thumb: the actions of the chart, and then the way to the next hand. */
export function Dock({ deal, isAnswered, onAnswer, onNext, onRange }: DockProps) {
  const dock = useRef<HTMLDivElement>(null);
  const changedAt = useRef(0);
  const byKeyboard = useRef(false);

  useLayoutEffect(() => {
    changedAt.current = performance.now();
    // The button that was pressed is gone. Whoever goes from button to button stays down here.
    if (byKeyboard.current) dock.current?.querySelector<HTMLElement>(isAnswered ? '[data-variant="primary"]' : 'button')?.focus({ preventScroll: true });
    byKeyboard.current = false;
  }, [deal, isAnswered]);

  const press = (act: () => void) => (e: MouseEvent) => {
    if (e.timeStamp - changedAt.current < SETTLE_MS) return;
    byKeyboard.current = e.detail === 0;
    // After the event: an iPhone only ticks when the button is still there at the end of the tap.
    setTimeout(act, 0);
  };

  return (
    <div ref={dock} className="r-dock" data-answered={isAnswered || undefined}>
      {isAnswered ? (
        <>
          <DockButton key="range" variant="tonal" onClick={press(onRange)}>
            See the range
          </DockButton>
          <DockButton key="next" variant="primary" shortcut="Space" onClick={press(onNext)}>
            Next
          </DockButton>
        </>
      ) : (
        lastOf(deal.trail).actions.map((action, i) => (
          <DockButton key={action.token} shortcut={String(i + 1)} onClick={press(() => onAnswer(i))} {...wordsFor(deal, action)} />
        ))
      )}
    </div>
  );
}

/** A click gives the focus to nobody. Otherwise Space would press this button again, or the one that had it before. */
const pressWithoutFocus = (e: MouseEvent) => {
  e.preventDefault();
  freeKeys();
};

function DockButton({ shortcut, ...rest }: ButtonProps) {
  const hasKeys = useStore(settings, ({ keyboard }) => keyboard);
  return <Button size="lg" block ref={useHapticTap()} shortcut={hasKeys ? shortcut : undefined} onMouseDown={pressWithoutFocus} {...rest} />;
}

type Action = ChartNode['actions'][number];

/** Colour and words of an action. The number gets a line of its own, so that even four buttons in a row have room for it. */
function wordsFor({ trail }: Deal, { kind, toBb, allIn }: Action): Pick<ButtonProps, 'variant' | 'children' | 'amount' | 'detail'> {
  switch (kind) {
    case 'fold':
      return { variant: 'fold', children: 'Fold' };
    case 'check':
      return { variant: 'call', children: 'Check' };
    case 'call': {
      const { position } = lastOf(trail);
      const price = toBb - ((position && betsAfter(trail)[position]) ?? 0);
      return { variant: 'call', children: 'Call', amount: size(price), detail: `need ${formatPercent(price / (potAfter(trail) + price))}` };
    }
    default:
      return allIn ? { variant: 'allin', children: 'All-in', detail: `${size(toBb)} bb` } : { variant: 'raise', children: 'Raise', detail: `to ${size(toBb)} bb` };
  }
}
