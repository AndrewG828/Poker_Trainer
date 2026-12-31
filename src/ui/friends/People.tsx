import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Friend } from '@/game/types';
import { Avatar, Button, CloseIcon, IconButton, Row, useReadTime } from '@/ui/kit';
import { placeOf } from './words';

/** How long the question stays before the row is itself again. */
const ASK_MS = 4000;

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
  useEffect(() => {
    if (asked === null) return;
    const timer = setTimeout(() => setAsked(null), ASK_MS);
    return () => clearTimeout(timer);
  }, [asked]);

  return people.map((person) => {
    const { id, name, colors, isBot, isMe, isHost, place } = person;
    const roles = [isHost && 'Host', isBot ? 'Bot' : placeOf(person)].filter(Boolean).join(' · ');
    const isAsked = asked === id;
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
            <Remove name={name} onConfirm={() => onRemove(id)} />
          ) : (
            <>
              {figures?.(person)}
              {onRemove && !isMe && !isBot && (
                <IconButton surface="fill" size="sm" label={`Take ${name} off the table`} onClick={() => setAsked(id)}>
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
function Remove({ name, onConfirm }: { readonly name: string; readonly onConfirm: () => void }) {
  const canAnswer = useReadTime();
  return (
    <Button variant="danger" size="sm" aria-label={`Remove ${name} for good`} onClick={() => canAnswer() && onConfirm()}>
      Remove
    </Button>
  );
}
