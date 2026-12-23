/** Finding a word in the glossary. */
import { GLOSSARY } from '@/coach/glossary';
import type { Term } from '@/coach/glossary';

const TERMS: readonly Term[] = Object.values(GLOSSARY).sort((a, b) => a.title.localeCompare(b.title, 'en'));

/** Only letters and figures count: "3 bet", "3-bet" and "3bet" are the same word. */
const plain = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '');
const joined = (text: string): string => plain(text).replaceAll(' ', '');

/** All terms that contain every word that was typed, those with it in their name first. Everything for an empty search. */
export function findTerms(query: string): readonly Term[] {
  const wanted = plain(query).split(' ').filter(Boolean);
  if (wanted.length === 0) return TERMS;
  const isNamed = ({ title }: Term) => joined(title).includes(joined(query));
  const isMeant = ({ title, text }: Term) => wanted.every((word) => plain(`${title} ${text}`).includes(word));
  return [...TERMS.filter(isNamed), ...TERMS.filter((term) => !isNamed(term) && isMeant(term))];
}
