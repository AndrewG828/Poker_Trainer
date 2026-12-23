import { useEffect, useRef, useState } from 'react';
import { exportAll } from '@/store/backup';
import { totalWorth } from '@/store/bankroll';
import { useStore } from '@/store/createStore';
import { handHistory } from '@/store/history';
import { formatMoney } from '@/poker/format';
import { Button, CheckIcon, Spinner } from '@/ui/kit';
import { copyText, fileName, saveFile, sizeOf } from './backup';
import { countOf, messageOf } from './words';

/** How long the button says that it has worked. */
const DONE_MS = 2000;

/** Made as soon as the row opens: browsers let a page copy or share only right after a tap, and collecting many hands takes a moment. */
function useBackup(): { readonly text: string | null; readonly problem: string | null } {
  const [made, setMade] = useState<{ text: string | null; problem: string | null }>({ text: null, problem: null });
  useEffect(() => {
    let isHere = true;
    exportAll().then(
      (text) => isHere && setMade({ text, problem: null }),
      (error: unknown) => isHere && setMade({ text: null, problem: messageOf(error) }),
    );
    return () => {
      isHere = false;
    };
  }, []);
  return made;
}

export function SaveBackup() {
  const { text, problem } = useBackup();
  const hands = useStore(handHistory)?.length ?? 0;
  const worth = useStore(totalWorth);
  const [copied, setCopied] = useState<'no' | 'yes' | 'by-hand'>('no');
  const [hasDownloaded, setDownloaded] = useState(false);
  const byHand = useRef<HTMLTextAreaElement>(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (copied === 'by-hand') byHand.current?.focus(); // which selects it all
  }, [copied]);

  if (problem) {
    return (
      <p className="s-problem" role="alert">
        {problem}
      </p>
    );
  }
  if (text === null) {
    return (
      <p className="s-fold-wait">
        <Spinner size={20} /> Collecting your hands
      </p>
    );
  }

  const copy = async (near: HTMLElement) => {
    const isDone = await copyText(text, near);
    setCopied(isDone ? 'yes' : 'by-hand');
    clearTimeout(timer.current);
    if (isDone) timer.current = window.setTimeout(() => setCopied('no'), DONE_MS);
  };
  return (
    <>
      <p>
        {countOf(hands, 'hand')}, a bankroll of {formatMoney(worth)}, your settings and what the bots know about you. {sizeOf(text)}.
      </p>
      {copied === 'by-hand' && (
        <>
          <p>This browser does not let the app copy. The text is selected, so you can copy it yourself.</p>
          <textarea ref={byHand} className="s-paste" readOnly rows={3} value={text} aria-label="Your backup" onFocus={(e) => e.currentTarget.select()} />
        </>
      )}
      <div className="s-buttons">
        <Button variant="tonal" onClick={() => void saveFile(text, fileName(new Date())).then(setDownloaded)}>
          Save file
        </Button>
        <Button variant="primary" icon={copied === 'yes' ? <CheckIcon size={18} /> : undefined} onClick={(e) => void copy(e.currentTarget)}>
          {copied === 'yes' ? 'Copied' : 'Copy'}
        </Button>
      </div>
      {hasDownloaded && <p role="status">The file is in your downloads. If it is not, this browser does not allow it here: use Copy instead.</p>}
    </>
  );
}
