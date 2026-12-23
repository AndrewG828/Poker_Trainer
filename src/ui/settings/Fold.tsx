import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { ChevronDownIcon, prefersStill } from '@/ui/kit';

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
    <div ref={fold} className="s-fold" data-open={open || undefined}>
      <button ref={button} type="button" className="k-row" data-danger={danger || undefined} aria-expanded={open} aria-controls={open ? id : undefined} onClick={onToggle}>
        <span className="k-row-leading">{icon}</span>
        <span className="k-row-main">
          <span className="k-row-text">
            <span>{title}</span>
            <span className="k-row-subtitle">{subtitle}</span>
          </span>
          <ChevronDownIcon size={16} className="s-fold-mark" />
        </span>
      </button>
      {open && (
        <div id={id} className="s-fold-body">
          {children}
        </div>
      )}
    </div>
  );
}
