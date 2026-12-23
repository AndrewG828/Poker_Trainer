/** Getting a backup out of the app and into it again, in a browser that may refuse any part of it. */
import { brain, session } from '@/game/app';
import { importAll, resetAll } from '@/store/backup';
import { loadMemory } from '@/store/memory';
import { persistence } from '@/store/storage';
import { navigate } from '@/ui/kit';

/* ---- the file ---- */

/** "340 KB", "1.2 MB" */
export function sizeOf(text: string): string {
  const kilobytes = new Blob([text]).size / 1000;
  return kilobytes < 1000 ? `${Math.max(1, Math.round(kilobytes))} KB` : `${(kilobytes / 1000).toFixed(1)} MB`;
}

/** "poker-trainer-2026-03-09.json", by the calendar of the player. */
export function fileName(now: Date): string {
  const [month, day] = [now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0'));
  return `poker-trainer-${now.getFullYear()}-${month}-${day}.json`;
}

/* ---- out ---- */

/** Chromium writes an error to the console when a frame without this right merely asks, so look first. */
function isForbidden(right: 'clipboard-read' | 'clipboard-write'): boolean {
  const { featurePolicy } = document as Document & { readonly featurePolicy?: { allowsFeature(name: string): boolean } };
  return featurePolicy !== undefined && !featurePolicy.allowsFeature(right);
}

/** False when the browser allows neither way. Then the player has to copy by hand. `near` is an element of the open sheet. */
export async function copyText(text: string, near: HTMLElement): Promise<boolean> {
  if (isForbidden('clipboard-write')) return copyTheOldWay(text, near);
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyTheOldWay(text, near);
  }
}

/** Null when the browser does not hand it out. Then the player has to paste by hand. */
export async function copiedText(): Promise<string | null> {
  if (isForbidden('clipboard-read')) return null;
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
}

/** Also works in frames that may not use the clipboard. What is copied has to be selected in the page for a moment. */
function copyTheOldWay(text: string, near: HTMLElement): boolean {
  const before = document.activeElement;
  const area = document.createElement('textarea');
  area.value = text;
  area.readOnly = true;
  area.className = 's-offstage';
  near.append(area);
  area.focus({ preventScroll: true }); // Safari does not do that by itself when something is selected
  area.select();
  let isDone = false;
  try {
    isDone = document.execCommand('copy');
  } catch {
    // Not offered here either.
  }
  area.remove();
  if (before instanceof HTMLElement) before.focus({ preventScroll: true });
  return isDone;
}

/**
 * Hands the file to the share sheet of a phone, because an installed web app cannot download there. Everywhere else it is
 * a download, and the answer is true: some frames refuse those without a word, so the player should hear about it.
 */
export async function saveFile(text: string, name: string): Promise<boolean> {
  const file = new File([text], name, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return false;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return false; // the player has changed their mind
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return true;
}

/* ---- in ---- */

const freshPage = () => location.reload();

/**
 * Replaces everything with a backup, and goes to the lobby. Rejects with a message for the player.
 * Wherever the browser keeps what was stored, the page starts afresh. Elsewhere that would lose it all again, so there the page goes on.
 */
export async function restore(text: string, reload = freshPage): Promise<void> {
  const isKept = persistence() === 'durable';
  if (!isKept) session.leave();
  await importAll(text);
  navigate('play', { replace: true });
  if (isKept) return reload();
  const memory = loadMemory();
  if (memory !== null) await brain.importMemory(memory).catch(() => {}); // bots that remember nothing play just as well
}

/** Back to the first visit. */
export async function startOver(reload = freshPage): Promise<void> {
  await resetAll();
  navigate('play', { replace: true });
  reload();
}
