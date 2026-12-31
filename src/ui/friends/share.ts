/** Getting the way to a table to somebody else. */
import { isOnlyHere } from '@/online/address';

/** What to send: a link where there is one, otherwise the code for people who have the same page open. */
export const messageFor = (code: string, invitation: string | null): string => (invitation ? `Play poker with me: ${invitation}` : `Play poker with me. The code of the table is ${code}`);

/** The address leads other devices to themselves instead of to this one. */
export const leadsNowhere = (invitation: string | null): boolean => invitation !== null && isOnlyHere(new URL(invitation).hostname);

export const canShare = (): boolean => typeof navigator.share === 'function';

/** Opens the menu of the system. Whoever closes it again has not made a mistake, so only real failures count. */
export async function share(code: string, invitation: string | null): Promise<boolean> {
  try {
    await navigator.share({ text: messageFor(code, invitation) });
    return true;
  } catch (error) {
    return error instanceof DOMException && error.name === 'AbortError';
  }
}

/** Without https there is no clipboard, and then the old way still works: a field nobody sees, selected and copied. */
function copySelected(text: string): boolean {
  const field = document.createElement('input');
  field.value = text;
  field.readOnly = true;
  field.className = 'sr-only';
  const focused = document.activeElement;
  document.body.append(field);
  field.focus({ preventScroll: true });
  field.select();
  field.setSelectionRange(0, text.length);
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  }
}

/** False when the browser allows none of it. The text then has to be there to be read and selected. */
export async function copy(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Not allowed here. The old way asks nobody.
  }
  return copySelected(text);
}
