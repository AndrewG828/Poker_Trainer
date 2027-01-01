/**
 * Keeps a table together whose devices are connected to different relays. A host like Vercel runs several of them side
 * by side, and all they have in common is a shelf: a place where each can read and write, but nobody can wait for another.
 *
 * There is one sheet for a table. Every relay there reads it again and again, adds what it knows, and writes it down once
 * more when another one has just written over it. Of two things known about a device the newer counts.
 */
import type { PeerId } from './link.ts';

export interface Shelf {
  /** Null when there is nothing, or when that cannot be found out. */
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<unknown>;
  /** Keeps the relay awake until this is done, where the host puts it to sleep as soon as nobody is connected. */
  hold?(work: Promise<void>): void;
}

export type RelayId = string;

/** Where a device is connected, or was last. */
export interface Place {
  readonly relay: RelayId;
  readonly page: string;
  readonly isHere: boolean;
  readonly at: number;
  /** When this page came. It stays the same when the page only renews its connection. */
  readonly since: number;
}

/** What somebody told last, each part as JSON. */
export interface Told {
  readonly shared: string;
  readonly secrets: readonly (readonly [PeerId, string])[];
  readonly at: number;
  /** When it was new. It stays the same when the same is only told again. */
  readonly since: number;
}

export interface Known {
  readonly place: Place;
  readonly told: Told | null;
}

/** What a relay writes about itself. `beat` counts how often. One that no longer counts up is gone, even if it has not said so. */
interface Sign {
  readonly beat: number;
  /** One that is new waits for the others to say what they know. */
  readonly is: 'new' | 'here' | 'gone';
}

interface Sheet {
  readonly relays: Readonly<Record<RelayId, Sign>>;
  readonly members: Readonly<Record<PeerId, Known>>;
}

/** Every look and every writing down counts against what a host gives for free in a month. */
const PACE = {
  /** Between two looks at the sheet while no other relay is there. */
  alone: 1000,
  together: 1000,
  /** The same while something is going on, and for how long that lasts after the last news. */
  busy: 300,
  calm: 1500,
  /** Between two looks when there is something new to say. */
  hurry: 40,
  /** A relay in company writes at least this often, to show that it is still there. */
  beat: 4500,
  /** One that is alone does it for the shelf, which forgets what nobody touches. */
  refresh: 180_000,
  /** After so much silence a relay counts as gone. */
  silence: 12_000,
  /** The same for one that was on the sheet before this one came. It may have been gone for long. */
  firstSilence: 3000,
  /** The shelf itself has this long for an answer. */
  answer: 3000,
};

export type Pace = typeof PACE;

/** How often a relay that goes says so, if others write over it. */
const GOODBYES = 6;

/** Later than `before`, whatever the clock of this relay says. */
export const stampAfter = (before: number): number => Math.max(Date.now(), before + 1);

interface Other {
  readonly sign: Sign;
  readonly heardAt: number;
  /** Whether it has written since this relay knows it. */
  readonly hasSpoken: boolean;
}

interface SharingOptions {
  readonly me: RelayId;
  readonly key: string;
  readonly shelf: () => Shelf;
  /** All that this relay knows about the table. */
  readonly known: () => Readonly<Record<PeerId, Known>>;
  /** Called after every look, for some relays may have fallen silent even if nothing else is new. */
  readonly learn: (members: Readonly<Record<PeerId, Known>>) => void;
  readonly pace?: Partial<Pace>;
}

export interface Sharing {
  /** Somebody is connected to this relay. Comes when all the others have said what they know, or have been silent for too long. */
  start(): Promise<void>;
  /** Whether another relay is there. */
  hears(relay: RelayId): boolean;
  /** Something is new here. */
  touch(): void;
  /** Nobody is connected to this relay any more. */
  stop(): void;
}

const EMPTY: Sheet = { relays: {}, members: {} };
const isSheet = (value: unknown): value is Sheet => typeof value === 'object' && value !== null && 'relays' in value && 'members' in value;

const isNewer = ({ place, told }: Known, than: Known | undefined): boolean => !than || place.at > than.place.at || (told?.at ?? 0) > (than.told?.at ?? 0);

export function share({ me, key, shelf, known, learn, pace: change }: SharingOptions): Sharing {
  const pace = { ...PACE, ...change };
  const others = new Map<RelayId, Other>();
  let beat = 0;
  let writtenAt = -Infinity;
  let newsAt = -Infinity;
  let isFirstLook = true;
  let isNew = true;
  let isHurried = false;
  let isOn = false;
  let looking: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let met = Promise.resolve();
  let meet = (): void => {};

  const isSilent = ({ heardAt, hasSpoken }: Other) => performance.now() - heardAt > (hasSpoken ? pace.silence : pace.firstSilence);
  const isThere = (other: Other) => other.sign.is !== 'gone' && !isSilent(other);
  const company = () => [...others].filter(([, other]) => isThere(other));
  const signsOf = (there: ReturnType<typeof company>): Sheet['relays'] => Object.fromEntries(there.map(([id, { sign }]) => [id, sign]));

  /** Null when the shelf is out of order, or does not answer in time. */
  const inTime = <T>(work: Promise<T>): Promise<T | null> => {
    let patience: ReturnType<typeof setTimeout> | undefined;
    const tooLate = new Promise<null>((resolve) => (patience = setTimeout(() => resolve(null), pace.answer)));
    return Promise.race([work.catch(() => null), tooLate]).finally(() => clearTimeout(patience));
  };

  const read = async (): Promise<Sheet> => {
    const sheet = await inTime(shelf().get(key));
    return isSheet(sheet) ? sheet : EMPTY;
  };

  const write = async (relays: Sheet['relays'], members: Sheet['members']): Promise<void> => {
    writtenAt = performance.now();
    await inTime(shelf().set(key, { relays, members } satisfies Sheet));
  };

  /** True when one has come that waits for an answer. */
  const countOthers = ({ relays }: Sheet): boolean => {
    const now = performance.now();
    let hasCome = false;
    for (const [id, sign] of Object.entries(relays)) {
      // What one relay writes can bring back an older sign of another.
      if (id === me || sign.beat <= (others.get(id)?.sign.beat ?? 0)) continue;
      others.set(id, { sign, heardAt: now, hasSpoken: !isFirstLook });
      hasCome ||= sign.is === 'new';
    }
    for (const [id, other] of others) if (!(id in relays) && isSilent(other)) others.delete(id);
    isFirstLook = false;
    return hasCome;
  };

  const look = async (): Promise<void> => {
    const sheet = await read();
    const hasCome = countOthers(sheet);
    const before = known();
    if (Object.entries(sheet.members).some(([id, one]) => isNewer(one, before[id]))) newsAt = performance.now();
    learn(sheet.members);
    const there = company();
    if (there.every(([, { hasSpoken }]) => hasSpoken)) {
      isNew = false;
      meet();
    }
    if (!isOn) return;
    const [all, age] = [known(), performance.now() - writtenAt];
    const isOutOfDate =
      sheet.relays[me]?.beat !== beat ||
      (there.length > 0
        ? hasCome || age > pace.beat || Object.entries(all).some(([id, one]) => isNewer(one, sheet.members[id]))
        : age > pace.refresh || Object.keys(sheet.relays).length > 1 || Object.keys(sheet.members).length > 0);
    if (!isOutOfDate) return;
    beat++;
    // Alone, a relay keeps to itself what it knows: nobody is there to read it, and it would soon be old.
    await write({ ...signsOf(there), [me]: { beat, is: isNew ? 'new' : 'here' } }, there.length > 0 ? all : {});
  };

  /** What is known has to outlast this relay, for those who come back to another one. */
  const sayGoodbye = async (): Promise<void> => {
    await looking;
    for (let attempt = 0; attempt < GOODBYES && !isOn; attempt++) {
      const sheet = await read();
      countOthers(sheet);
      learn(sheet.members);
      const all = known();
      const isSaid = attempt > 0 && (sheet.relays[me]?.is ?? 'gone') === 'gone';
      if (isOn || (isSaid && !Object.entries(all).some(([id, one]) => isNewer(one, sheet.members[id])))) return;
      beat++;
      await write({ ...signsOf(company()), [me]: { beat, is: 'gone' } }, all);
      await new Promise((resolve) => setTimeout(resolve, pace.busy));
    }
  };

  const wait = () => {
    clearTimeout(timer);
    const isBusy = performance.now() - newsAt < pace.calm;
    const ms = isHurried ? pace.hurry : isNew || (isBusy && company().length > 0) ? pace.busy : company().length > 0 ? pace.together : pace.alone;
    // Two that always look at the same time would write over each other every time.
    timer = setTimeout(go, ms * (0.75 + Math.random() / 2));
  };

  const go = () => {
    isHurried = false;
    looking = look().then(() => {
      looking = null;
      if (isOn) wait();
    });
  };

  return {
    start() {
      if (isOn) return met;
      isOn = isFirstLook = isNew = true;
      others.clear();
      met = new Promise((resolve) => (meet = resolve));
      // One that is still under way goes on by itself.
      if (!looking) go();
      return met;
    },
    hears(relay) {
      const other = others.get(relay);
      return other !== undefined && other.hasSpoken && isThere(other);
    },
    touch() {
      if (!isOn || isHurried || company().length === 0) return;
      isHurried = true;
      newsAt = performance.now();
      if (!looking) wait();
    },
    stop() {
      if (!isOn) return;
      isOn = false;
      clearTimeout(timer);
      meet();
      const goodbye = sayGoodbye();
      shelf().hold?.(goodbye);
    },
  };
}
