import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Glass } from './Glass';
import { useLinger } from './hooks';

export interface ToastOptions {
  readonly icon?: ReactNode;
  /** One short word: "Undo". */
  readonly action?: { readonly label: string; readonly onPress: () => void };
  /** How long it stays. Default 2600, with an action 5000. */
  readonly ms?: number;
}

interface ToastState extends ToastOptions {
  readonly id: number;
  readonly text: string;
}

let current: ToastState | null = null;
let seq = 0;
const listeners = new Set<() => void>();

function publish(next: ToastState | null): void {
  current = next;
  listeners.forEach((notify) => notify());
}

/** Shows a short message at the top of the screen. A new one replaces the one before. */
export function toast(text: string, options: ToastOptions = {}): void {
  publish({ id: ++seq, text, ...options });
}

export function dismissToast(): void {
  publish(null);
}

/** Rendered once by App. The region exists all the time, or screen readers would miss the first message. */
export function ToastHost() {
  const state = useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => current,
    () => null,
  );
  const [last, setLast] = useState<ToastState | null>(null);
  if (state && state !== last) setLast(state); // kept for the exit animation
  const box = useRef<HTMLDivElement>(null);
  const visible = useLinger(state !== null, 320, box);

  useEffect(() => {
    if (!state) return;
    const timer = setTimeout(dismissToast, state.ms ?? (state.action ? 5000 : 2600));
    return () => clearTimeout(timer);
  }, [state]);

  return createPortal(
    <div className="k-toasts" role="status" aria-live="polite">
      {visible && last && (
        <Glass key={last.id} ref={box} size="bar" capsule k={0.7} className="k-toast" data-closed={!state || undefined}>
          <span className="k-toast-body">
            {last.icon}
            <span className="k-toast-text">{last.text}</span>
            {last.action && (
              <button
                type="button"
                className="k-toast-action"
                onClick={() => {
                  last.action?.onPress();
                  dismissToast();
                }}
              >
                {last.action.label}
              </button>
            )}
          </span>
        </Glass>
      )}
    </div>,
    document.body,
  );
}
