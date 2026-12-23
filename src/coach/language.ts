/** The rules that every text for the player has to keep, for tests. */
import type { Explanation, Level } from './types';

const words = (text: string): number => text.split(/[ \u00a0]+/).filter(Boolean).length;
const sentences = (text: string): number => text.split(/(?<=[.!?])\s+/).length;

const EXPERT_WORDS = /\b(equity|spr|mdf|ev|fold equity)\b/i;
const JARGON =
  /\b(equity|spr|mdf|ev|ranges?|solver|[345]-bet\w*|c-bet\w*|semi-bluff|bluff-catcher|implied|pot odds|block\w*|overbet|nuts|combos|realis\w+|polar\w*|merged|thin|open(?:s|ing)?|limp\w*|squeez\w*|defen[cd]\w*|dominat\w*|kickers?|a set|trips|overpair|gutshot|checked down|out of position|lojack|hijack|cutoff|under the gun)\b/i;
/** What the player reads about is balanced play, whoever works it out. */
const MACHINE = /\b(solver|gto|optimal)\b/i;
const BLAME = /\b(unlucky|terrible|awful|horrible|stupid|obviously|you should have|your mistake)\b/i;

/** "Good call: ", or "Good call in balanced play: " where it is not the best one against these very players. "Right on the line: " is about the price. */
const PRAISE = /^(?:Good|Well|Easy|Right(?! on the line))(?: [a-z-]+)+: /;
export const isPraise = (body: string): boolean => PRAISE.test(body);

/** What is wrong with the language of an explanation. */
export function faults({ headline, body, points }: Pick<Explanation, 'headline' | 'body' | 'points'>, level: Level): readonly string[] {
  const all = [headline, body, ...points];
  const fault = (name: string, texts: readonly string[], isWrong: (text: string) => boolean): string[] =>
    texts.filter(isWrong).map((text) => `${name}: ${text}`);
  /** The first words behind "Good call: " or "Good call in balanced play: ". */
  const start = (text: string): string => text.replace(PRAISE, '').toLowerCase().split(/[ ,:]+/).slice(0, 3).join(' ');
  return [
    ...fault('more than six words', [headline], (text) => words(text) > 6),
    ...fault('more than 40 words', [body], (text) => words(text) > 40),
    ...fault('more than two sentences', [body], (text) => sentences(text) > 2),
    ...fault('more than one sentence', points, (text) => sentences(text) > 1),
    ...fault('no full stop', [body, ...points], (text) => !text.endsWith('.')),
    ...fault('no capital', all, (text) => !/^[A-Z\d]/.test(text)),
    ...fault('small letter after a full stop', all, (text) => /[.?] [a-z]/.test(text)),
    ...fault('broken', all, (text) => /undefined|NaN|Infinity|null|[ ]{2}| [.,:;]|\.\.|[^\x20-\x7e\u00a0]|!|-\d|\b0\u00a0bb|\$0(?:\.00)?(?![\d.]*\d)/.test(text)),
    ...fault('wrong article', all, (text) => /\ba (?:[aei]|o(?!ne)|8|11%|18%)|\ban (?!8|11|18|SPR)[^aeiou]/i.test(text)),
    ...fault('said twice', all, (text) => /\b(?:about|only|just) (?:(?:under|over) \d|0%)|\b([a-z]+) \1\b/i.test(text)),
    ...fault('two colons in a sentence', all, (text) => text.split(/(?<=[.!?])\s+/).some((sentence) => sentence.split(':').length > 2)),
    // A price is exact ("it costs 2 bb to win 6 bb"), a result is not.
    ...fault('exact average', all, (text) => /\b(?:worth|gives? up|gave up|saves?|loses?|earns?|better by|costs|threw away) (?:\d[\d.,]*\u00a0bb|\$\d[\d.,]*(?![\d.,]))(?! to win)/.test(text)),
    ...fault('blames', all, (text) => BLAME.test(text)),
    ...fault('speaks of machines', all, (text) => MACHINE.test(text)),
    ...fault('says the headline again', [body], (text) => start(text) === start(headline)),
    ...(level === 'beginner' ? fault('jargon', all, (text) => JARGON.test(text)) : []),
    ...(level === 'standard' ? fault('expert word', all, (text) => EXPERT_WORDS.test(text)) : []),
    ...(points.length > 4 ? ['more than four points'] : []),
    ...(new Set(points).size < points.length ? ['the same point twice'] : []),
  ];
}
