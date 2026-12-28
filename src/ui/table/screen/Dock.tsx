import { useMemo } from 'react';
import type { ReactNode } from 'react';
import type { SessionState } from '@/game/types';
import type { AmountUnits } from '@/poker/format';
import { Glass } from '@/ui/kit';
import { ActPanel } from './ActPanel';
import { ChancePanel } from './ChancePanel';
import { CrossFade } from './CrossFade';
import { dockFor, type DockModel } from './dockModel';
import { LoadingPanel } from './LoadingPanel';
import { OverPanel, type OverPanelProps } from './OverPanel';
import { WaitPanel, WatchPanel } from './WaitPanel';
import { statusLine, written } from './words';

interface PanelProps extends Omit<OverPanelProps, 'dock' | 'isPractice'> {
  readonly dock: DockModel;
  readonly state: SessionState;
  readonly units: AmountUnits;
  /** The verdict on the last decision, if the player wants to see it right away. */
  readonly verdict: ReactNode;
  /** The player has folded and does not want to wait for the end. */
  readonly isSkipping: boolean;
  readonly onSkip: () => void;
}

interface DockProps extends Omit<PanelProps, 'dock'> {
  /** The review lies on top of it. */
  readonly isCovered: boolean;
}

/** Everything the player's thumbs need. It never changes its size, only what is on it. */
export function Dock({ isCovered, ...rest }: DockProps) {
  const { state } = rest;
  const dock = useMemo(() => dockFor(state), [state]);
  return (
    <Glass as="section" size="bar" radius={33} pad={6} k={0.5} aria-label="Your decision" tabIndex={-1} className="dock" data-kind={dock.kind} data-covered={isCovered || undefined} inert={isCovered}>
      <CrossFade id={panelId(dock)}>
        <Panel dock={dock} {...rest} />
      </CrossFade>
    </Glass>
  );
}

function Panel({ dock, state, units, verdict, isSkipping, onSkip, ...over }: PanelProps) {
  switch (dock.kind) {
    case 'act':
      return <ActPanel dock={dock} units={units} />;
    case 'wait':
      return <WaitPanel dock={dock} units={units} status={statusLine(state, written(units))} verdict={verdict} />;
    case 'watch':
      if (dock.chance) return <ChancePanel chance={dock.chance} />;
      return <WatchPanel dock={dock} status={statusLine(state, written(units))} verdict={verdict} isSkipping={isSkipping} onSkip={onSkip} />;
    case 'over':
      return <OverPanel dock={dock} units={units} isPractice={state.practice !== null} {...over} />;
    case 'loading':
      return <LoadingPanel progress={dock.progress} />;
  }
}

/** What fades over into what. Every decision has a panel of its own, with a choice that starts afresh. */
function panelId(dock: DockModel): string {
  if (dock.kind === 'act') return dock.id;
  if (dock.kind === 'watch') return dock.chance ? 'chance' : dock.folded ? 'folded' : 'watch';
  return dock.kind;
}
