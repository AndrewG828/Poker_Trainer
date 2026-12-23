import type { Level } from '@/coach/types';
import { useStore } from '@/store/createStore';
import { changeSettings, DEFAULT_SETTINGS, settings } from '@/store/settings';
import type { Settings } from '@/store/types';
import { ControlRow, Section, Slider } from '@/ui/kit';
import { PickRow } from './PickRow';
import type { Pick } from './PickRow';
import { exploitWord } from './words';

const LEVELS: readonly Pick<Level>[] = [
  { value: 'beginner', label: 'Beginner', text: 'Plain words, and milder grades for small slips.' },
  { value: 'standard', label: 'Standard', text: 'The usual poker terms and the usual limits.' },
  { value: 'expert', label: 'Expert', text: 'Short and technical, with the strictest limits. The Call button keeps the price to itself.' },
];

const REVIEWS: readonly Pick<Settings['autoReview']>[] = [
  { value: 'off', label: 'Never', text: 'You open it yourself with the Review button.' },
  { value: 'mistakes', label: 'Mistakes', text: 'After hands with an inaccuracy or worse.' },
  { value: 'every', label: 'Every hand', text: 'After every hand in which you had a real decision.' },
];

const VERDICTS: readonly Pick<Settings['livePill']>[] = [
  { value: 'off', label: 'Off', text: 'Nothing is said before the hand is over.' },
  { value: 'mistakes', label: 'Mistakes', text: 'One short word as soon as a play has cost you something.' },
  { value: 'every', label: 'Every play', text: 'One short word after everything you do.' },
];

export function CoachSettings() {
  const { level, autoReview, livePill, exploit } = useStore(settings);
  return (
    <Section title="Coach">
      <PickRow label="Level" options={LEVELS} value={level} onChange={(next) => changeSettings({ level: next })} />
      <PickRow label="Review opens by itself" options={REVIEWS} value={autoReview} onChange={(next) => changeSettings({ autoReview: next })} />
      <PickRow label="Verdict while you play" options={VERDICTS} value={livePill} onChange={(next) => changeSettings({ livePill: next })} />
      <ControlRow
        label="Bots use your habits"
        value={exploitWord(exploit)}
        hint="Adaptive bots notice what you do too often or too rarely, and lean on it. They never see your cards."
      >
        <Slider
          label="Bots use your habits"
          value={exploit}
          valueText={exploitWord(exploit)}
          ticks={[DEFAULT_SETTINGS.exploit]}
          onChange={(next) => changeSettings({ exploit: next })}
        />
      </ControlRow>
    </Section>
  );
}
