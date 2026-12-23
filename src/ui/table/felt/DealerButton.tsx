import { memo } from 'react';
import type { Box } from './layout';
import { useMotion, type Motion } from './motion';
import { placed } from './Plate';

export const DealerButton = memo(function DealerButton({ box, motion }: { readonly box: Box; readonly motion: Motion | null }) {
  const button = useMotion<HTMLDivElement>(motion);
  return (
    <div ref={button} className="f-dealer" aria-hidden="true" style={{ ...placed(box), fontSize: box.h * 0.56 }}>
      D
    </div>
  );
});
