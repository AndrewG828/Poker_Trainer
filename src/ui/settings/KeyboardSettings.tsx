import { useStore } from '@/store/createStore';
import { changeSettings, settings } from '@/store/settings';
import { Section, ToggleRow } from '@/ui/kit';

const KEYS: readonly { readonly keys: readonly string[]; readonly does: string }[] = [
  { keys: ['F'], does: 'Fold' },
  { keys: ['C'], does: 'Check or call' },
  { keys: ['R'], does: 'Bet or raise' },
  { keys: ['A'], does: 'All-in' },
  { keys: ['1', '–', '5'], does: 'Choose a bet size' },
  { keys: ['↑', '↓'], does: 'A little more or less' },
  { keys: ['Shift', '↑', '↓'], does: 'In bigger steps' },
  { keys: ['Enter'], does: 'Confirm' },
  { keys: ['Esc'], does: 'Back' },
  { keys: ['Space'], does: 'Skip ahead, next hand' },
  { keys: ['V'], does: 'Open the review' },
  { keys: ['H'], does: 'Ask for a hint' },
];

/** Only where there is a real keyboard. */
export function KeyboardSettings() {
  const isOn = useStore(settings, ({ keyboard }) => keyboard);
  return (
    <Section title="Keyboard">
      <ToggleRow title="Play with the keyboard" checked={isOn} onChange={(next) => changeSettings({ keyboard: next })} />
      <dl className="s-keys" data-off={!isOn || undefined}>
        {KEYS.map(({ keys, does }) => (
          <div key={does}>
            <dt>
              {keys.map((key) => (key === '–' ? <span key={key}>–</span> : <kbd key={key}>{key}</kbd>))}
            </dt>
            <dd>{does}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
