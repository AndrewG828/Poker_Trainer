import type { ReactNode } from 'react';
import type { ChartIndex } from '@/brain/types';
import { ChevronDownIcon, PeopleIcon, Pill, Popover, Segmented } from '@/ui/kit';
import type { Setup } from './address';

interface SetupPickerProps {
  readonly index: ChartIndex;
  readonly setup: Setup;
  readonly onChange: (setup: Setup) => void;
  /** Written on the button. */
  readonly children: ReactNode;
  /** The same for screen readers, without abbreviations. */
  readonly spoken: string;
  /** Further choices, under players and stacks. */
  readonly more?: ReactNode;
}

/** The button that says at which table we are, and the panel in which that is chosen. */
export function SetupPicker({ index, setup, onChange, children, spoken, more }: SetupPickerProps) {
  const { players, depth } = setup;
  return (
    <Popover
      label="Table"
      width={358}
      trigger={
        <Pill className="r-setup" icon={<PeopleIcon />} aria-label={spoken}>
          {children}
          <ChevronDownIcon />
        </Pill>
      }
    >
      <div className="r-setup-panel k-surface">
        <Choice label="Players" options={index.players} value={players} onChange={(next) => onChange({ players: next, depth })} />
        <Choice label="Stacks, in big blinds" options={index.depths} value={depth} onChange={(next) => onChange({ players, depth: next })} />
        {more}
      </div>
    </Popover>
  );
}

interface ChoiceProps {
  readonly label: string;
  readonly options: readonly number[];
  readonly value: number;
  readonly onChange: (value: number) => void;
}

function Choice({ label, options, value, onChange }: ChoiceProps) {
  const isOpen = options.length > 1;
  return (
    <div className="r-choice">
      <p className="r-choice-label">
        <span>{label}</span>
        {!isOpen && <b>{value}</b>}
      </p>
      {isOpen && <Segmented label={label} options={options.map((option) => ({ value: option, label: String(option) }))} value={value} onChange={onChange} />}
    </div>
  );
}
