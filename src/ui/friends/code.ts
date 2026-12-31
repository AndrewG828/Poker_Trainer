/** Codes and links of tables, however they arrive. */
import { cleanCode, isCode } from '@/online/saved';

/** What somebody has typed or pasted, as a code: a whole link will do, or the message it came in. It can still be too short. */
export function codeIn(text: string): string {
  const linked = /#\/?friends\/([^\s?&]+)/i.exec(text)?.[1];
  return cleanCode(linked ?? wordIn(text) ?? wordIn(text.toUpperCase()) ?? text);
}

/** The last word that can be a code. In a message all others are small, unless the code is as well. */
const wordIn = (text: string): string | undefined => text.match(/\b[A-Z\d]{5}\b/g)?.findLast(isCode);

/** The code letter by letter, for the ear. */
export const spelled = (code: string): string => [...code].join(' ');
