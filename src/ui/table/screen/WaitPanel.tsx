import type { ReactNode } from 'react';
import { formatAmount, type AmountUnits } from '@/poker/format';
import { CheckIcon } from '@/ui/kit';
import { useSession } from '../session';
import { isQueued, queueOptions, type WaitDock, type WatchDock } from './dockModel';
import { DockButton } from './DockButton';
import { useGuard } from './guard';
import { MainRow } from './MainRow';

interface WaitPanelProps {
  readonly dock: WaitDock;
  readonly units: AmountUnits;
  /** What is going on. */
  readonly status: string;
  /** The verdict on the last decision, if the player wants to see it right away. */
  readonly verdict: ReactNode;
}

/** Others are acting: three decisions that can be made ahead. */
export function WaitPanel({ dock: { price, queued }, units, status, verdict }: WaitPanelProps) {
  const session = useSession();
  const guard = useGuard();
  return (
    <>
      <div className="dock-row" role="group" aria-label="Decide ahead">
        {queueOptions(price).map((option) => {
          const isOn = isQueued(option.queued, queued);
          return (
            <DockButton
              key={option.words}
              className="dock-ahead"
              variant={isOn ? 'primary' : 'tonal'}
              aria-pressed={isOn}
              icon={<span className="dock-check">{isOn && <CheckIcon size={13} />}</span>}
              amount={option.amount === null ? undefined : formatAmount(option.amount, units)}
              guard={guard}
              onPress={() => session.queue(isOn ? null : option.queued)}
            >
              {option.words}
            </DockButton>
          );
        })}
      </div>
      <StatusRow status={status} verdict={verdict} />
    </>
  );
}

interface WatchPanelProps extends Pick<WaitPanelProps, 'status' | 'verdict'> {
  readonly dock: WatchDock;
  /** The result has been asked for, but the bots still have to think it through. */
  readonly isSkipping: boolean;
  readonly onSkip: () => void;
}

/** Nothing left to decide in this hand. */
export function WatchPanel({ dock: { folded }, status, verdict, isSkipping, onSkip }: WatchPanelProps) {
  const guard = useGuard();
  if (!folded) return <StatusRow status={status} verdict={verdict} isAlone />;
  return (
    <>
      <StatusRow status={isSkipping ? 'Playing it out' : status} verdict={verdict} />
      <MainRow label="What next">
        <DockButton size="lg" className="dock-wide" shortcut="Space" loading={isSkipping} guard={guard} onPress={onSkip}>
          Skip to result
        </DockButton>
      </MainRow>
    </>
  );
}

interface StatusRowProps extends Pick<WaitPanelProps, 'status' | 'verdict'> {
  readonly isAlone?: boolean;
}

function StatusRow({ status, verdict, isAlone = false }: StatusRowProps) {
  return (
    <div className="dock-row dock-status" data-alone={isAlone || undefined}>
      <p key={verdict ? 'beside' : 'alone'}>{status}</p>
      {verdict}
    </div>
  );
}
