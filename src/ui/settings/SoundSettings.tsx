import { tick } from '@/game/haptics';
import { sound } from '@/game/sound';
import { useStore } from '@/store/createStore';
import { changeSettings, settings } from '@/store/settings';
import { ControlRow, Section, Slider, SoundOffIcon, SoundOnIcon, ToggleRow, useMediaQuery } from '@/ui/kit';

/** Two chips on the felt: the sound that is heard most often. */
const sample = () => {
  sound.unlock();
  sound.play('chips');
};

export function SoundSettings() {
  const { sound: isOn, volume, haptics } = useStore(settings);
  const isTouched = useMediaQuery('(any-pointer: coarse)');
  return (
    <Section title={isTouched ? 'Sound and touch' : 'Sound'}>
      <ToggleRow
        title="Table sounds"
        subtitle="Cards, chips and your turn."
        checked={isOn}
        onChange={(next) => {
          changeSettings({ sound: next });
          if (next) sample();
        }}
      />
      <ControlRow label="Volume" value={`${Math.round(volume * 100)}%`} data-disabled={!isOn || undefined}>
        <div className="s-volume">
          <SoundOffIcon size={20} />
          <Slider label="Volume" value={volume} disabled={!isOn} onChange={(next) => changeSettings({ volume: next })} onCommit={sample} />
          <SoundOnIcon size={20} />
        </div>
      </ControlRow>
      {isTouched && (
        <ToggleRow
          title="Vibration"
          subtitle="A small tick under your finger, on phones that allow it."
          checked={haptics}
          onChange={(next) => {
            changeSettings({ haptics: next });
            tick('confirm');
          }}
        />
      )}
    </Section>
  );
}
