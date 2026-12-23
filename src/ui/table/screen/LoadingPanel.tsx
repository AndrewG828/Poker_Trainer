import { useEffect, useState } from 'react';
import { ProgressRing } from '@/ui/kit';

/** ms. Faster than this nobody waits, and a flash of something else would only disturb. */
const PATIENCE_MS = 250;

/** The engine is on its way. The table is already there, only the buttons are not. */
export function LoadingPanel({ progress }: { readonly progress: number }) {
  const [isSlow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="dock-loading" data-shown={isSlow || undefined}>
      <ProgressRing value={progress} size={28} stroke={3.5} label="Loading" />
      <p>Your opponents are getting ready</p>
    </div>
  );
}
