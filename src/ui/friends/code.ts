/** Codes and links of tables, however they arrive. */
import { cleanCode, isCode } from '@/online/saved';

/** What somebody has typed or pasted, as a code: a whole link will do, or the message it came in. It can still be too short. */
export function codeIn(text: string): string {
  const linked = /#\/?friends\/([^\s?&]+)/i.exec(text)?.[1];
  const word = text.match(/\b[A-Z\d]{5}\b/g)?.findLast(isCode);
  return cleanCode(linked ?? word ?? text);
}

/** The code letter by letter, for the ear. */
export const spelled = (code: string): string => [...code].join(' ');
