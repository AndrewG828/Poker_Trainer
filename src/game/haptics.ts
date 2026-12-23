/**
 * Small ticks under the finger. Android vibrates whenever it is asked to. An
 * iPhone only ticks when a real finger taps a native switch, so there the button
 * itself has to take part: that is what `useHapticTap` is for.
 */
import { useCallback, type RefCallback } from 'react';
import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { hapticTap, isIOS } from '@/ui/kit/ios';

export type HapticKind =
  /** A button or a choice. */
  | 'select'
  /** A step of a slider. */
  | 'detent'
  /** Something that counts: an all-in, for example. */
  | 'confirm'
  | 'warning';

/** Vibration in ms, or vibration and pause in turn. */
const PATTERNS: Readonly<Record<HapticKind, number | number[]>> = { select: 8, detent: 5, confirm: 15, warning: [15, 70, 15] };

/** Does nothing on iPhones, on devices without a motor and when the player switched it off. */
export function tick(kind: HapticKind = 'select'): void {
  if (!settings.get().haptics || !('vibrate' in navigator)) return;
  // Before the first touch of the page Chrome refuses, and complains in the console.
  if (navigator.userActivation?.hasBeenActive === false) return;
  navigator.vibrate(PATTERNS[kind]);
}

const isOff = (button: HTMLElement): boolean => button.matches(':disabled, [aria-disabled="true"]');

/**
 * A ref for buttons that tick when they are tapped:
 *
 *     <button ref={useHapticTap()} onClick={fold}><span>Fold</span></button>
 *
 * Keep the text of the button inside an element of its own. On an iPhone the
 * button gets an invisible second child, which React would throw away with the
 * next change of a bare text. A button that is switched off does not tick.
 */
export function useHapticTap(kind: HapticKind = 'select'): RefCallback<HTMLElement> {
  const wanted = useStore(settings, ({ haptics }) => haptics);
  return useCallback(
    (button: HTMLElement | null) => {
      if (!button || !wanted) return;
      if (isIOS) {
        const remove = hapticTap(button);
        // The switch ticks because its label is tapped, unless the label is told not to pass the tap on.
        button.querySelector(':scope > label')?.addEventListener('click', (event) => {
          if (isOff(button)) event.preventDefault();
        });
        return remove;
      }
      const onClick = () => {
        if (!isOff(button)) tick(kind);
      };
      button.addEventListener('click', onClick);
      return () => button.removeEventListener('click', onClick);
    },
    [wanted, kind],
  );
}
