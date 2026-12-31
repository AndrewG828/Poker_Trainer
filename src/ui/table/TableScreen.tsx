import { useEffect } from 'react';
import { friends, session } from '@/game/app';
import { useStore } from '@/store/createStore';
import { savedSession } from '@/store/session';
import { navigate } from '@/ui/kit';
import { FailedTable } from './screen/FailedTable';
import { OpenTable } from './screen/OpenTable';
import { useWakeLock } from './screen/useWakeLock';
import './screen/table.css';

/** The table for one. Without an open one it goes on with the one that was left, or to the lobby if there is none. Friends who are still playing come first. */
export default function TableScreen() {
  const state = useStore(session);
  const { phase, loading, setup } = state;
  useEffect(() => {
    if (session.get().phase !== 'closed') return;
    if (friends.get().stage !== 'none') navigate('friends', { replace: true });
    else if (savedSession.get()) void session.resume();
    else navigate('play', { replace: true });
  }, [phase]);
  useWakeLock();

  if (phase === 'closed' || !setup) return null;
  return loading?.error ? <FailedTable /> : <OpenTable state={state} setup={setup} />;
}
