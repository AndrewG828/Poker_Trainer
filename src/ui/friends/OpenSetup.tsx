import type { FriendsSetup } from '@/online/protocol';
import { ControlRow, Menu, Row, Section, Segmented, ToggleRow } from '@/ui/kit';
import { BOT_CHOICES } from './words';

const SEATS = [2, 3, 4, 5, 6, 7, 8].map((players) => ({ value: players, label: players, ariaLabel: `${players} seats` }));
const STACKS = [50, 100, 200].map((depth) => ({ value: depth, label: `${depth} bb`, ariaLabel: `${depth} big blinds` }));

interface OpenSetupProps {
  readonly setup: FriendsSetup;
  readonly onChange: (changes: Partial<FriendsSetup>) => void;
}

/** Everything about a table for friends. The chips are only for this table, so there are no stakes to choose. */
export function OpenSetup({ setup: { players, depth, bots, hints }, onChange }: OpenSetupProps) {
  const choice = BOT_CHOICES.find(({ value }) => value === bots) ?? BOT_CHOICES[0];
  const items = BOT_CHOICES.map(({ value, label, text }) => ({ label, detail: text, checked: value === bots, onSelect: () => onChange({ bots: value }) }));
  return (
    <Section className="fr-setup" footer="The chips count only here, not for your bankroll.">
      <ControlRow label="Seats">
        <Segmented label="Seats" options={SEATS} value={players} onChange={(next) => onChange({ players: next })} />
      </ControlRow>
      <Menu label="Free seats" width={290} align="end" items={items} trigger={<Row title="Free seats" value={choice.label} subtitle={choice.text} chevron="menu" />} />
      <ControlRow label="Stacks" className="fr-stacks">
        <Segmented label="Stacks" options={STACKS} value={depth} onChange={(next) => onChange({ depth: next })} />
      </ControlRow>
      <ToggleRow
        title="Help during a hand"
        subtitle={hints ? 'Everybody can ask for hints, and turn on verdicts in the settings.' : 'The coach speaks when the hand is over.'}
        checked={hints}
        onChange={(next) => onChange({ hints: next })}
      />
    </Section>
  );
}
