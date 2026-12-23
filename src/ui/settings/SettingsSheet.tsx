import { lazy, Suspense, useState } from 'react';
import { BookIcon, Row, Section, Sheet, useMediaQuery } from '@/ui/kit';
import { whenLoaded } from '@/whenLoaded';
import { CoachSettings } from './CoachSettings';
import { DataSettings } from './DataSettings';
import { KeyboardSettings } from './KeyboardSettings';
import { LookSettings } from './LookSettings';
import { SoundSettings } from './SoundSettings';
import { TableSettings } from './TableSettings';
import './settings.css';

const loadHelp = () => import('@/ui/help/HelpSheet');
const HelpSheet = lazy(loadHelp);

interface SettingsSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

/** The help, because somebody may come from the table with a question, and everything the player can change. Each setting works at once, so there is nothing to save. */
export default function SettingsSheet({ open, onClose }: SettingsSheetProps) {
  const [help, setHelp] = useState<'unused' | 'open' | 'closed'>('unused');
  const hasKeys = useMediaQuery('(hover: hover) and (pointer: fine)');
  return (
    <>
      <Sheet open={open} onClose={onClose} title="Settings" className="s">
        <Section>
          <Row title="How it works" subtitle="The rules, the coach and the bots" leading={<BookIcon />} chevron onClick={() => whenLoaded(loadHelp, () => setHelp('open'))} />
        </Section>
        <TableSettings />
        <CoachSettings />
        <SoundSettings />
        <LookSettings />
        {hasKeys && <KeyboardSettings />}
        <DataSettings onRestored={onClose} />
      </Sheet>
      {help !== 'unused' && (
        <Suspense fallback={null}>
          <HelpSheet open={help === 'open'} onClose={() => setHelp('closed')} />
        </Suspense>
      )}
    </>
  );
}
