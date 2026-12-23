/** What the bots remember about the player: the text of `Brain.exportMemory()`, kept between visits. */
import { createSlot, localText } from './storage';
import { isText } from './validate';

const slot = createSlot<string>(localText, { key: 'memory', version: 1, parse: (data) => (isText(data) ? data : null) });

/** For `Brain.importMemory()` after the start. Null when the bots have not seen anything yet. */
export const loadMemory = (): string | null => slot.read();
export const saveMemory = (memory: string): void => slot.write(memory);
export const clearMemory = (): void => slot.clear();
