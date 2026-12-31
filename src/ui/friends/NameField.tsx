import type { KeyboardEvent, Ref } from 'react';
import { LONGEST_NAME } from '@/online/protocol';

interface NameFieldProps {
  readonly value: string;
  readonly onChange: (name: string) => void;
  /** Somebody wanted to go on without one. */
  readonly isMissing: boolean;
  /** What the key at the end of the keyboard does. */
  readonly enter: 'next' | 'go' | 'done';
  /** Instead of sending the form, for every key but 'go'. */
  readonly onEnter: () => void;
  readonly ref?: Ref<HTMLInputElement>;
}

export function NameField({ value, onChange, isMissing, enter, onEnter, ref }: NameFieldProps) {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || enter === 'go' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    onEnter();
  };
  return (
    <label className="fr-field" data-missing={isMissing || undefined}>
      <span className="fr-field-label">Your name</span>
      <input
        ref={ref}
        name="nickname"
        value={value}
        placeholder="Name"
        maxLength={LONGEST_NAME}
        autoComplete="nickname"
        autoCapitalize="words"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint={enter}
        aria-invalid={isMissing || undefined}
        aria-describedby="fr-name-note"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <span id="fr-name-note" className="fr-field-note" role={isMissing ? 'alert' : undefined}>
        {isMissing ? 'Enter a name first, so that the others know you.' : 'The others see it at the table.'}
      </span>
    </label>
  );
}
