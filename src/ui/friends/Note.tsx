import type { ReactNode } from 'react';
import type { Trouble } from '@/online/friends';
import { WarningIcon } from '@/ui/kit';
import { TROUBLES } from './words';

/** What went wrong, and what helps. It stands where the player goes on. */
export function Note({ trouble, children }: { readonly trouble: Trouble; readonly children?: ReactNode }) {
  const { title, text } = TROUBLES[trouble];
  return (
    <div className="fr-note k-card k-surface" role="alert">
      <WarningIcon size={22} />
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
        {children}
      </div>
    </div>
  );
}
