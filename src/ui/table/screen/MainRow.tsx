import type { ReactNode } from 'react';

interface MainRowProps {
  readonly label: string;
  readonly children: ReactNode;
}

export function MainRow({ label, children }: MainRowProps) {
  return (
    <div className="dock-row" data-main="" role="group" aria-label={label} tabIndex={-1}>
      {children}
    </div>
  );
}
