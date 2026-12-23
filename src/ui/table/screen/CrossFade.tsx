import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { FADE_MS } from '@/ui/kit';

interface CrossFadeProps {
  /** What is shown. When it changes, the old content fades out while the new one fades in at the same place. */
  readonly id: string;
  readonly children: ReactNode;
}

/** Changes between two contents without a jump. The one that leaves takes no more taps. */
export function CrossFade({ id, children }: CrossFadeProps) {
  const [shown, setShown] = useState(id);
  const [leaving, setLeaving] = useState<{ readonly id: string; readonly node: ReactNode } | null>(null);
  const last = useRef(children);
  if (shown !== id) {
    setShown(id);
    setLeaving({ id: shown, node: last.current });
  }
  useLayoutEffect(() => {
    last.current = children;
  });
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), FADE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);
  return (
    <div className="dock-fade">
      {leaving && (
        <div key={leaving.id} className="dock-panel" data-leaving="" inert>
          {leaving.node}
        </div>
      )}
      <div key={id} className="dock-panel">
        {children}
      </div>
    </div>
  );
}
