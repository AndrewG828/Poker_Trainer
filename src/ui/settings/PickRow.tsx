import type { ReactNode } from 'react';
import { ControlRow, Segmented } from '@/ui/kit';

export interface Pick<T extends string> {
  readonly value: T;
  readonly label: string;
  /** What it changes, in one short sentence. Shown while it is chosen. */
  readonly text: ReactNode;
}

interface PickRowProps<T extends string> {
  readonly label: string;
  readonly options: readonly Pick<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}

/** One choice out of a few, with a sentence below that says what the chosen one does. */
export function PickRow<T extends string>({ label, options, value, onChange }: PickRowProps<T>) {
  return (
    <ControlRow label={label} hint={options.find((option) => option.value === value)?.text}>
      <Segmented label={label} options={options} value={value} onChange={onChange} className="s-picks" />
    </ControlRow>
  );
}
