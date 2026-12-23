import { useState } from 'react';
import { formatMoney } from '@/poker/format';
import { START, totalWorth } from '@/store/bankroll';
import { useStore } from '@/store/createStore';
import { handHistory } from '@/store/history';
import { Button } from '@/ui/kit';
import { startOver } from './backup';
import { useReadTime } from './useReadTime';
import { countOf, messageOf } from './words';

/** The second of two steps: opening the row was the first. */
export function StartOver({ onCancel }: { readonly onCancel: () => void }) {
  const hands = useStore(handHistory)?.length ?? 0;
  const worth = useStore(totalWorth);
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const isRead = useReadTime();
  const erase = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await startOver();
    } catch (error) {
      setProblem(messageOf(error));
      setBusy(false);
    }
  };
  return (
    <>
      <p>
        {countOf(hands, 'hand')}, a bankroll of {formatMoney(worth)}, your settings and what the bots know about you will be gone for good. You start again with {formatMoney(START)}.
      </p>
      {problem && (
        <p className="s-problem" role="alert">
          {problem}
        </p>
      )}
      <div className="s-buttons">
        <Button variant="tonal" disabled={isBusy} onClick={onCancel}>
          Keep
        </Button>
        <Button variant="danger" loading={isBusy} onClick={() => isRead() && void erase()}>
          Delete all
        </Button>
      </div>
    </>
  );
}
