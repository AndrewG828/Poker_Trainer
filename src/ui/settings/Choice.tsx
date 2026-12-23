import { useId } from 'react';
import type { ReactNode } from 'react';

interface ChoiceProps<T extends string> {
  readonly label: string;
  readonly options: readonly { readonly value: T; readonly label: string; readonly picture: ReactNode }[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}

/** A choice between pictures, for what is better seen than described. Real radio buttons, so arrow keys and screen readers know what to do. */
export function Choice<T extends string>({ label, options, value, onChange }: ChoiceProps<T>) {
  const name = useId();
  return (
    <div className="s-choice" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <label key={option.value} className="s-choice-item">
          <input type="radio" name={name} checked={option.value === value} onChange={() => onChange(option.value)} />
          <span className="s-choice-picture" aria-hidden="true">
            {option.picture}
          </span>
          <span className="s-choice-label">{option.label}</span>
        </label>
      ))}
    </div>
  );
}
