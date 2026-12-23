import { parseCards } from '@/poker/cards';
import { useStore } from '@/store/createStore';
import { changeSettings, settings } from '@/store/settings';
import type { Felt, Settings, Speed } from '@/store/types';
import { CardRow } from '@/ui/cards';
import { ControlRow, Section, ToggleRow } from '@/ui/kit';
import { Choice } from './Choice';
import { PickRow } from './PickRow';
import type { Pick } from './PickRow';

const FELTS: readonly { readonly value: Felt; readonly label: string }[] = [
  { value: 'emerald', label: 'Emerald' },
  { value: 'midnight', label: 'Midnight' },
  { value: 'graphite', label: 'Graphite' },
  { value: 'bordeaux', label: 'Bordeaux' },
];
const felts = FELTS.map((felt) => ({ ...felt, picture: <span className="s-felt" data-felt={felt.value} /> }));

const SUITS = parseCards('As Kh Qd Jc');
const decks = ([['four', 'Four colours'], ['two', 'Two colours']] as const).map(([value, label]) => ({
  value,
  label,
  picture: <CardRow cards={SUITS} width={30} gap={-7} deck={value} />,
}));

const UNITS: readonly Pick<Settings['units']>[] = [
  { value: 'bb', label: 'Big blinds', text: 'A bet of $6 at $1/$2 reads “3 bb”. That is how poker is taught.' },
  { value: 'money', label: 'Dollars', text: 'A bet of three big blinds at $1/$2 reads “$6”.' },
];

const SPEEDS: readonly Pick<Speed>[] = [
  { value: 'relaxed', label: 'Relaxed', text: 'More time to follow what everybody does.' },
  { value: 'normal', label: 'Normal', text: 'Bots take about a second for a decision.' },
  { value: 'fast', label: 'Fast', text: 'Short pauses, for when you know the flow.' },
  { value: 'turbo', label: 'Turbo', text: 'Hardly any pauses: the most hands in the least time.' },
];

export function TableSettings() {
  const { felt, deck, units, speed, confirmBig, autoNext } = useStore(settings);
  return (
    <Section title="Table">
      <ControlRow label="Felt">
        <Choice label="Felt" options={felts} value={felt} onChange={(next) => changeSettings({ felt: next })} />
      </ControlRow>
      <ControlRow label="Cards">
        <Choice label="Cards" options={decks} value={deck} onChange={(next) => changeSettings({ deck: next })} />
      </ControlRow>
      <PickRow label="Amounts" options={UNITS} value={units} onChange={(next) => changeSettings({ units: next })} />
      <PickRow label="Speed" options={SPEEDS} value={speed} onChange={(next) => changeSettings({ speed: next })} />
      <ToggleRow
        title="Confirm big bets"
        subtitle="All-ins and bets over twice the pot need a second tap."
        checked={confirmBig}
        onChange={(next) => changeSettings({ confirmBig: next })}
      />
      <ToggleRow
        title="Deal the next hand by itself"
        subtitle="After a few seconds, as long as no review is open."
        checked={autoNext}
        onChange={(next) => changeSettings({ autoNext: next })}
      />
    </Section>
  );
}
