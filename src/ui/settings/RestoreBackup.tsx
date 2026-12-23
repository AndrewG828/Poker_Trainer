import { useEffect, useRef, useState } from 'react';
import type { ClipboardEvent } from 'react';
import { formatMoney } from '@/poker/format';
import { inspectBackup, type BackupInfo } from '@/store/backup';
import { totalWorth } from '@/store/bankroll';
import { useStore } from '@/store/createStore';
import { handHistory } from '@/store/history';
import { Button } from '@/ui/kit';
import { copiedText, restore } from './backup';
import { useReadTime } from './useReadTime';
import { countOf, dayOf, messageOf } from './words';

interface RestoreBackupProps {
  readonly onCancel: () => void;
  /** Only called where the page goes on. Usually it starts afresh. */
  readonly onRestored: () => void;
}

/** First the text, then a look at what is in it, and only then the button that replaces everything. */
export function RestoreBackup({ onCancel, onRestored }: RestoreBackupProps) {
  const [found, setFound] = useState<{ readonly text: string; readonly info: BackupInfo } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);

  const read = (text: string) => {
    try {
      setFound({ text, info: inspectBackup(text) });
    } catch (error) {
      setProblem(messageOf(error));
    }
  };
  const paste = async () => {
    const text = await copiedText();
    if (text !== null) return read(text);
    setProblem('This browser does not let the app read what you copied. Paste it into the field yourself.');
    box.current?.focus();
  };
  /** Takes the text without putting it into the field: with many hands that alone takes a phone seconds. */
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const text = e.clipboardData.getData('text');
    if (!text) return;
    e.preventDefault();
    read(text);
  };

  if (found) return <Replace {...found} onCancel={onCancel} onRestored={onRestored} />;
  return (
    <>
      <textarea
        ref={box}
        className="s-paste"
        rows={2}
        value=""
        placeholder="Paste your backup here"
        aria-label="Backup"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        onPaste={onPaste}
        onChange={(e) => read(e.currentTarget.value)}
      />
      {problem && (
        <p className="s-problem" role="alert">
          {problem}
        </p>
      )}
      <input
        ref={file}
        type="file"
        accept="application/json,text/plain,.json,.txt"
        hidden
        onChange={(e) => {
          const [chosen] = e.currentTarget.files ?? [];
          e.currentTarget.value = ''; // so that the same file can be chosen again
          chosen?.text().then(read, () => setProblem('This file could not be read.'));
        }}
      />
      <div className="s-buttons">
        <Button variant="tonal" onClick={() => file.current?.click()}>
          Choose file
        </Button>
        <Button variant="tonal" onClick={() => void paste()}>
          Paste
        </Button>
      </div>
    </>
  );
}

interface ReplaceProps extends RestoreBackupProps {
  readonly text: string;
  readonly info: BackupInfo;
}

/** What is here next to what would be here afterwards. */
function Replace({ text, info, onCancel, onRestored }: ReplaceProps) {
  const hands = useStore(handHistory)?.length ?? 0;
  const worth = useStore(totalWorth);
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const isRead = useReadTime();
  const table = useRef<HTMLTableElement>(null);
  useEffect(() => table.current?.focus({ preventScroll: true }), []); // the button that had it is gone
  const replace = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await restore(text);
      onRestored();
    } catch (error) {
      setProblem(messageOf(error));
      setBusy(false);
    }
  };
  return (
    <>
      <table ref={table} className="s-compare" tabIndex={-1} aria-label="What would change">
        <thead>
          <tr>
            <td />
            <th scope="col">Here now</th>
            <th scope="col">Backup</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">From</th>
            <td>Today</td>
            <td>{info.savedAt === null ? 'Unknown' : dayOf(info.savedAt)}</td>
          </tr>
          <tr>
            <th scope="row">Hands</th>
            <td className="num">{hands.toLocaleString('en')}</td>
            <td className="num">{info.hands.toLocaleString('en')}</td>
          </tr>
          <tr>
            <th scope="row">Bankroll</th>
            <td className="num">{formatMoney(worth)}</td>
            <td className="num">{formatMoney(info.worth)}</td>
          </tr>
        </tbody>
      </table>
      {info.skipped > 0 && <p>{countOf(info.skipped, 'hand')} in it cannot be read and will be left out.</p>}
      <p>The backup takes the place of everything that is here now, your settings included.</p>
      {problem && (
        <p className="s-problem" role="alert">
          {problem}
        </p>
      )}
      <div className="s-buttons">
        <Button variant="tonal" disabled={isBusy} onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="danger" loading={isBusy} onClick={() => isRead() && void replace()}>
          Replace
        </Button>
      </div>
    </>
  );
}
