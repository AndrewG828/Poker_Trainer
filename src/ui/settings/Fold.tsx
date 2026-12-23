import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { prefersStill, Row } from '@/ui/kit';

interface FoldProps {
  readonly title: string;
  readonly subtitle: string;
  readonly icon: ReactNode;
  readonly danger?: boolean;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly children: ReactNode;
}

/** A row that opens in place, for what needs a second look but no page of its own. */
export function Fold({ title, subtitle, icon, danger, open, onToggle, children }: FoldProps) {
  const id = useId();
  const fold = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open || !fold.current) return;
    const { current: box } = fold;
    let height = 0;
    // What is inside may ask one more question. Its buttons have to stay in view.
    const observer = new ResizeObserver(() => {
      const grown = box.offsetHeight > height;
      height = box.offsetHeight;
      if (grown) box.scrollIntoView({ block: 'nearest', behavior: prefersStill() ? 'auto' : 'smooth' });
    });
    observer.observe(box);
    const opener = button.current;
    return () => {
      observer.disconnect();
      if (document.activeElement === document.body) opener?.focus({ preventScroll: true }); // closed from the inside
    };
  }, [open]);
  return (
    <div ref={fold} className="s-fold">
      <Row ref={button} leading={icon} title={title} subtitle={subtitle} danger={danger} chevron="fold" aria-expanded={open} aria-controls={open ? id : undefined} onClick={onToggle} />
      {open && (
        <div id={id} className="s-fold-body">
          {children}
        </div>
      )}
    </div>
  );
}
