import type { Settings } from '@/store/types';

/**
 * Writes the settings that are pure styling to <html>, where the CSS picks them up. Nothing re-renders:
 * felt, deck and glass change by custom properties alone. Call it at start-up and after every change.
 */
export function applyAppearance(
  settings: Pick<Settings, 'glass' | 'solid' | 'motion' | 'felt' | 'deck'>,
  root: HTMLElement = document.documentElement,
): void {
  root.style.setProperty('--lg-user', String(settings.glass));
  root.dataset.glass = settings.solid ? 'solid' : 'liquid';
  root.dataset.motion = settings.motion;
  root.dataset.felt = settings.felt;
  root.dataset.deck = settings.deck;
}
