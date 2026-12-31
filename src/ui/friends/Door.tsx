import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { FriendsState } from '@/online/friends';
import { cleanName, type FriendsSetup } from '@/online/protocol';
import { isCode, loadFriends } from '@/online/saved';
import { Button, Segmented } from '@/ui/kit';
import { codeIn } from './code';
import { NameField } from './NameField';
import { Note } from './Note';
import { OpenSetup } from './OpenSetup';

type Way = 'open' | 'join';

const WAYS = [
  { value: 'open', label: 'Open a table' },
  { value: 'join', label: 'Join with a code' },
] as const;

interface DoorProps {
  readonly trouble: FriendsState['trouble'];
  /** The table a link leads to. Then only the name is missing. */
  readonly invited: string | null;
  /** Pressed, and not there yet. */
  readonly isBusy: boolean;
  readonly onOpen: (name: string, setup: FriendsSetup) => void;
  readonly onJoin: (name: string, code: string) => void;
}

/** Who you are, and then the table: a new one, or one that somebody else has opened. */
export function Door({ trouble, invited, isBusy, onOpen, onJoin }: DoorProps) {
  const [saved] = useState(loadFriends);
  const [name, setName] = useState(saved.name);
  const [way, setWay] = useState<Way>(invited ? 'join' : 'open');
  const [code, setCode] = useState(invited ?? '');
  const [setup, setSetup] = useState(saved.setup);
  const [isNameMissing, setNameMissing] = useState(false);
  const [lastInvited, setLastInvited] = useState(invited);
  if (lastInvited !== invited) {
    setLastInvited(invited);
    if (invited) {
      setWay('join');
      setCode(invited);
    }
  }
  const nameField = useRef<HTMLInputElement>(null);
  const codeField = useRef<HTMLInputElement>(null);
  const isInvited = invited !== null && trouble === null;

  useEffect(() => {
    if (!saved.name) nameField.current?.focus({ preventScroll: true });
  }, [saved]);

  const choose = (next: Way) => {
    setWay(next);
    if (next === 'join' && name && !isCode(code)) requestAnimationFrame(() => codeField.current?.focus({ preventScroll: true }));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    const own = cleanName(name);
    if (!own) {
      setNameMissing(true);
      nameField.current?.focus();
    } else if (way === 'join') {
      if (isCode(code)) onJoin(own, code);
      else codeField.current?.focus();
    } else {
      onOpen(own, setup);
    }
  };

  return (
    <form className="fr-door" noValidate onSubmit={submit}>
      {trouble && <Note trouble={trouble} />}
      {isInvited && (
        <p className="fr-invited">
          You are invited to the table <b className="num">{invited}</b>. Who should the others see?
        </p>
      )}
      <NameField
        ref={nameField}
        value={name}
        isMissing={isNameMissing}
        enter={isInvited || (way === 'join' && isCode(code)) ? 'go' : way === 'join' ? 'next' : 'done'}
        onEnter={() => (way === 'join' ? codeField.current?.focus() : nameField.current?.blur())}
        onChange={(next) => {
          setName(next);
          setNameMissing(false);
        }}
      />
      {!isInvited && <Segmented label="How to play" options={WAYS} value={way} onChange={choose} />}
      {way === 'open' && !isInvited ? (
        <OpenSetup setup={setup} onChange={(changes) => setSetup({ ...setup, ...changes })} />
      ) : (
        !isInvited && (
          <label className="fr-field fr-field-code">
            <span className="fr-field-label">Code of the table</span>
            <input
              ref={codeField}
              className="num"
              value={code}
              placeholder="ABCDE"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              onChange={(e) => setCode(codeIn(e.target.value))}
            />
            <span className="fr-field-note">Five letters and digits. You can paste the whole link too.</span>
          </label>
        )
      )}
      <Button type="submit" variant="primary" size="lg" block loading={isBusy} disabled={way === 'join' && !isCode(code)}>
        {way === 'open' ? 'Open the table' : isInvited ? 'Join the table' : 'Join'}
      </Button>
    </form>
  );
}
