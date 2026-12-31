import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { SessionState } from '@/game/types';
import type { AmountUnits } from '@/poker/format';
import { Glass } from '@/ui/kit';
import { ActPanel } from './ActPanel';
import { ChancePanel } from './ChancePanel';
import { AwayPanel } from './ComeBack';
import { CrossFade } from './CrossFade';
import { dockFor, type DockModel } from './dockModel';
import { LoadingPanel } from './LoadingPanel';
import { OverPanel, type OverPanelProps } from './OverPanel';
import { WaitPanel, WatchPanel } from './WaitPanel';
import { TurnClock } from './TurnClock';
import { statusLine, written } from './words';

interface PanelProps extends Omit<OverPanelProps, 'dock' | 'isPractice' | 'dealtAt'> {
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
export function Dock({ isCovered, state: latest, ...rest }: DockProps) {
  const isAnswering = latest.company?.isAnswering ?? false;
  const state = useBeforeAnswer(latest, isAnswering);
  const dock = useMemo(() => dockFor(state), [state]);
  return (
    <Glass as="section" size="bar" radius={33} pad={6} k={0.5} aria-label="Your decision" tabIndex={-1} className="dock" data-kind={dock.kind} data-covered={isCovered || undefined} data-answering={isAnswering || undefined} inert={isCovered}>
      {latest.company && <TurnClock endsAt={latest.company.turnEndsAt} />}
      <CrossFade id={panelId(dock)}>
        <Panel dock={dock} state={state} {...rest} />
      </CrossFade>
    </Glass>
  );
}

/** At a table with friends an answer has to reach the dealer first. Until then the dock stays as it was, and nothing on it can be pressed once more. */
function useBeforeAnswer(state: SessionState, isAnswering: boolean): SessionState {
  const [last, setLast] = useState(state);
  if (!isAnswering && last !== state) setLast(state);
  return isAnswering ? last : state;
}

function Panel({ dock, state, units, verdict, isSkipping, onSkip, ...over }: PanelProps) {
  switch (dock.kind) {
    case 'act':
      return <ActPanel dock={dock} units={units} />;
    case 'wait':
      return <WaitPanel dock={dock} units={units} status={statusLine(state, written(units))} verdict={verdict} />;
    case 'watch':
      if (dock.chance) return <ChancePanel chance={dock.chance} />;
      return <WatchPanel dock={dock} status={statusLine(state, written(units), isSkipping)} verdict={verdict} isSkipping={isSkipping} onSkip={onSkip} />;
    case 'over':
      return <OverPanel dock={dock} units={units} isPractice={state.practice !== null} dealtAt={state.company?.nextAt} {...over} />;
    case 'away':
      return <AwayPanel status={statusLine(state, written(units))} onBack={over.onBack} />;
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
