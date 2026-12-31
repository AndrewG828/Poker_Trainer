import { useState } from 'react';
import { useStore } from '@/store/createStore';
import { persistenceStatus } from '@/store/storage';
import { ImportIcon, PlusIcon, Section, ShareIcon, toast, TrashIcon, WarningIcon } from '@/ui/kit';
import { isInstalled, isIOS } from '@/ui/kit/ios';
import { Fold } from './Fold';
import { HomeScreen } from './HomeScreen';
import { RestoreBackup } from './RestoreBackup';
import { SaveBackup } from './SaveBackup';
import { StartOver } from './StartOver';

/** What the player has collected: how to keep it, move it to another device, or be rid of it. */
export function DataSettings({ onRestored }: { readonly onRestored: () => void }) {
  const [open, setOpen] = useState<'home' | 'save' | 'restore' | 'reset' | null>(null);
  const isLost = useStore(persistenceStatus) === 'session';
  const foldOf = (name: NonNullable<typeof open>) => ({ open: open === name, onToggle: () => setOpen((now) => (now === name ? null : name)) });
  const close = () => setOpen(null);
  return (
    <Section title="Your data" className="s-data" footer="Everything stays in this browser. Only at a table with friends the others see your name, your chips and what you do.">
      {isLost && (
        <div className="s-warning" role="note">
          <WarningIcon />
          <p>
            <strong>Not kept after you close this page.</strong> This browser does not let the app store anything here. Copy a backup when you stop, and restore it next time.
          </p>
        </div>
      )}
      {isIOS && !isInstalled() && (
        <Fold title="Add to your Home Screen" subtitle="A bigger table, and your hands are kept" icon={<PlusIcon />} {...foldOf('home')}>
          <HomeScreen />
        </Fold>
      )}
      <Fold title="Back up" subtitle="Hands, bankroll and settings in one file" icon={<ShareIcon />} {...foldOf('save')}>
        <SaveBackup />
      </Fold>
      <Fold title="Restore a backup" subtitle="From a copied text or a file" icon={<ImportIcon />} {...foldOf('restore')}>
        <RestoreBackup
          onCancel={close}
          onRestored={() => {
            close();
            onRestored();
            toast('Your backup is back.');
          }}
        />
      </Fold>
      <Fold title="Start over" subtitle="Delete everything in this browser" icon={<TrashIcon />} danger {...foldOf('reset')}>
        <StartOver onCancel={close} />
      </Fold>
    </Section>
  );
}
