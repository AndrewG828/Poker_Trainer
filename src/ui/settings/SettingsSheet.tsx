import { lazy, Suspense, useState } from 'react';
import { BookIcon, Row, Section, Sheet, useMediaQuery } from '@/ui/kit';
import { CoachSettings } from './CoachSettings';
import { DataSettings } from './DataSettings';
import { KeyboardSettings } from './KeyboardSettings';
import { LookSettings } from './LookSettings';
import { SoundSettings } from './SoundSettings';
import { TableSettings } from './TableSettings';
import './settings.css';

const HelpSheet = lazy(() => import('@/ui/help/HelpSheet'));

interface SettingsSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

/** Everything the player can change. Each setting works at once, so there is nothing to save. */
export default function SettingsSheet({ open, onClose }: SettingsSheetProps) {
  const [help, setHelp] = useState<'unused' | 'open' | 'closed'>('unused');
  const hasKeys = useMediaQuery('(hover: hover) and (pointer: fine)');
  return (
    <>
      <Sheet open={open} onClose={onClose} title="Settings" className="s">
        <TableSettings />
        <CoachSettings />
        <SoundSettings />
        <LookSettings />
        {hasKeys && <KeyboardSettings />}
        <DataSettings onRestored={onClose} />
        <Section>
          <Row title="How it works" subtitle="The coach, the bots and the words" leading={<BookIcon />} chevron onClick={() => setHelp('open')} />
        </Section>
      </Sheet>
      {help !== 'unused' && (
        <Suspense fallback={null}>
          <HelpSheet open={help === 'open'} onClose={() => setHelp('closed')} />
        </Suspense>
      )}
    </>
  );
}
