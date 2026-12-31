import { useMemo, useState } from 'react';
import type { FriendsSession } from '@/online/player';
import { useStore } from '@/store/createStore';
import { OpenTable } from '@/ui/table/screen/OpenTable';
import { useWakeLock } from '@/ui/table/screen/useWakeLock';
import { SessionContext } from '@/ui/table/session';
import { friends } from './live';
import { useFocusKept } from './useFocusKept';
import { WaitingRoom } from './WaitingRoom';
import '@/ui/table/screen/table.css';

interface FriendsTableProps {
  readonly session: FriendsSession;
  readonly onLeave: () => void;
}

/** The table friends are sitting at. Until the first cards are dealt it is a room where they wait for each other. */
export function FriendsTable({ session, onLeave }: FriendsTableProps) {
  const state = useStore(session);
  const { phase, company, setup } = state;
  const isWaiting = phase === 'closed';
  const [hasWaited, setWaited] = useState(false);
  if (isWaiting && !hasWaited) setWaited(true);
  const together = useMemo(() => ({ leave: onLeave, comeBack: session.comeBack, deal: friends.deal }), [session, onLeave]);
  useWakeLock();
  useFocusKept(isWaiting);

  if (!company || !setup) return null;
  if (isWaiting) return <WaitingRoom company={company} onLeave={onLeave} />;
  return (
    <SessionContext value={session}>
      <div className="fr-table" data-rises={hasWaited || undefined}>
        <OpenTable state={state} setup={setup} together={together} />
      </div>
    </SessionContext>
  );
}
