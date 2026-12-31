import { useEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode, Ref } from 'react';
import type { Friend } from '@/game/types';
import { Avatar, Button, CloseIcon, IconButton, Row, useReadTime } from '@/ui/kit';
import { useLast } from '@/ui/table/screen/useLast';
import { placeOf } from './words';

/** How long the question stays before the row is itself again. Whoever pressed a key may have to listen to it first. */
const ASK_MS = { pointer: 4000, key: 10_000 };

interface PeopleProps {
  readonly people: readonly Friend[];
  /** At the end of a row, chips for example. */
  readonly figures?: (person: Friend) => ReactNode;
  /** Only whoever has opened the table can do that. */
  readonly onRemove?: (id: string) => void;
}

/** Who is at the table, one row each. */
export function People({ people, figures, onRemove }: PeopleProps) {
  const [asked, setAsked] = useState<string | null>(null);
  const [pressedBy, setPressedBy] = useState<keyof typeof ASK_MS>('pointer');
  const lastAsked = useLast(asked);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (pressedBy === 'key' && document.activeElement === document.body) button.current?.focus();
    if (asked === null) return;
    const timer = setTimeout(() => setAsked(null), ASK_MS[pressedBy]);
    return () => clearTimeout(timer);
  }, [asked, pressedBy]);
  const ask = (id: string) => (e: MouseEvent) => {
    setPressedBy(e.detail === 0 ? 'key' : 'pointer');
    setAsked(id);
  };

  return people.map((person) => {
    const { id, name, colors, isBot, isMe, isHost, place } = person;
    const roles = [isHost && 'Host', isBot ? 'Bot' : placeOf(person)].filter(Boolean).join(' · ');
    const isAsked = asked === id;
    const ref = lastAsked === id ? button : undefined;
    return (
      <Row
        key={id}
        className="fr-person"
        data-place={place}
        leading={<Avatar name={name} colors={colors} size={36} />}
        title={isMe ? `${name} (you)` : name}
        subtitle={roles || undefined}
        trailing={
          isAsked && onRemove ? (
            <Remove ref={ref} name={name} onConfirm={() => onRemove(id)} />
          ) : (
            <>
              {figures?.(person)}
              {onRemove && !isMe && !isBot && (
                <IconButton surface="fill" size="sm" label={`Take ${name} off the table`} ref={ref} onClick={ask(id)}>
                  <CloseIcon />
                </IconButton>
              )}
            </>
          )
        }
      />
    );
  });
}

/** Stands where the finger just was, and whoever is removed cannot come back. */
function Remove({ name, onConfirm, ref }: { readonly name: string; readonly onConfirm: () => void; readonly ref: Ref<HTMLButtonElement> | undefined }) {
  const canAnswer = useReadTime();
  return (
    <Button ref={ref} variant="danger" size="sm" aria-label={`Remove ${name} for good`} onClick={() => canAnswer() && onConfirm()}>
      Remove
    </Button>
  );
}
