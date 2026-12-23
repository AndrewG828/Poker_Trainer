import { useStore } from '@/store/createStore';
import { changeSettings, DEFAULT_SETTINGS, settings } from '@/store/settings';
import type { Settings } from '@/store/types';
import { ControlRow, Section, Slider, ToggleRow } from '@/ui/kit';
import { GlassPreview } from './GlassPreview';
import { PickRow } from './PickRow';
import type { Pick } from './PickRow';
import { glassWord } from './words';

const MOTIONS: readonly Pick<Settings['motion']>[] = [
  { value: 'system', label: 'System', text: 'Follows the setting of your device.' },
  { value: 'reduced', label: 'Reduced', text: 'Things fade in and out instead of moving.' },
  { value: 'full', label: 'Full', text: 'Cards and chips always move, whatever your device says.' },
];

export function LookSettings() {
  const { glass, solid, motion } = useStore(settings);
  return (
    <Section title="Appearance">
      <ControlRow label="Liquid Glass" value={solid ? 'Off' : glassWord(glass)}>
        <GlassPreview />
        <Slider
          label="Liquid Glass, from clear to tinted"
          value={glass}
          valueText={glassWord(glass)}
          ticks={[DEFAULT_SETTINGS.glass]}
          disabled={solid}
          onChange={(next) => changeSettings({ glass: next })}
        />
      </ControlRow>
      <ToggleRow
        title="Solid surfaces"
        subtitle="Nothing shines through. Easier to read, and easier on the battery."
        checked={solid}
        onChange={(next) => changeSettings({ solid: next })}
      />
      <PickRow label="Motion" options={MOTIONS} value={motion} onChange={(next) => changeSettings({ motion: next })} />
    </Section>
  );
}
