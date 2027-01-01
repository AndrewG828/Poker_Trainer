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

interface Sheet {
  /** How often each relay has written. One that no longer counts up is gone. */
  readonly relays: Readonly<Record<RelayId, number>>;
  readonly members: Readonly<Record<PeerId, Known>>;
}

const PACE = {
  /** Between two looks at the sheet while no other relay is there. */
  alone: 1000,
  together: 250,
  /** Between two looks when there is something new to say. */
  hurry: 40,
  /** A relay in company writes at least this often, to show that it is still there. */
  beat: 2000,
  /** One that is alone does it for the shelf, which forgets what nobody touches. */
  refresh: 180_000,
  /** After so much silence a relay counts as gone. */
  silence: 7000,
  /** The same for one that was on the sheet before this one came. It may have been gone for long. */
  firstSilence: 2500,
};

export type Pace = typeof PACE;

/** Later than `before`, whatever the clock of this relay says. */
export const stampAfter = (before: number): number => Math.max(Date.now(), before + 1);

interface Other {
  beat: number;
  heardAt: number;
  /** Whether it has written since this relay knows it. */
  hasSpoken: boolean;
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
  /** Comes when all the other relays have said what they know, or have been silent for too long. */
  readonly met: Promise<void>;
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
  let isFirstLook = true;
  let isLooking = false;
  let isHurried = false;
  let isOver = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let meet = (): void => {};
  const met = new Promise<void>((resolve) => (meet = resolve));

  const isSilent = ({ heardAt, hasSpoken }: Other) => performance.now() - heardAt > (hasSpoken ? pace.silence : pace.firstSilence);
  const company = () => [...others].filter(([, other]) => !isSilent(other));

  const read = async (): Promise<Sheet> => {
    const sheet = await shelf().get(key).catch(() => null);
    return isSheet(sheet) ? sheet : EMPTY;
  };

  const write = async (relays: Sheet['relays'], members: Sheet['members']): Promise<void> => {
    writtenAt = performance.now();
    await shelf().set(key, { relays, members } satisfies Sheet).catch(() => {});
  };

  const countOthers = ({ relays }: Sheet) => {
    const now = performance.now();
    for (const [id, count] of Object.entries(relays)) {
      const other = others.get(id);
      if (id === me || other?.beat === count) continue;
      others.set(id, { beat: count, heardAt: now, hasSpoken: !isFirstLook });
    }
    // One that is still on the sheet would count as a new one.
    for (const [id, other] of others) if (!(id in relays) && isSilent(other)) others.delete(id);
    isFirstLook = false;
  };

  const look = async (): Promise<void> => {
    const sheet = await read();
    countOthers(sheet);
    learn(sheet.members);
    const there = company();
    if (there.every(([, { hasSpoken }]) => hasSpoken)) meet();
    if (isOver) return;
    const [all, age] = [known(), performance.now() - writtenAt];
    const isOutOfDate = there.length > 0
      ? sheet.relays[me] !== beat || age > pace.beat || Object.entries(all).some(([id, one]) => isNewer(one, sheet.members[id]))
      : sheet.relays[me] === undefined || age > pace.refresh || Object.keys(sheet.relays).length > 1 || Object.keys(sheet.members).length > 0;
    if (!isOutOfDate) return;
    beat++;
    // Alone, a relay keeps to itself what it knows: nobody is there to read it, and it would soon be old.
    await write({ ...Object.fromEntries(there.map(([id, other]) => [id, other.beat])), [me]: beat }, there.length > 0 ? all : {});
  };

  /** What is known has to outlast this relay, for those who come back to another one. */
  const sayGoodbye = async (): Promise<void> => {
    countOthers(await read());
    await write(Object.fromEntries(company().map(([id, other]) => [id, other.beat])), known());
  };

  const wait = () => {
    clearTimeout(timer);
    const ms = isHurried ? pace.hurry : company().length > 0 ? pace.together : pace.alone;
    // Two that always look at the same time would write over each other every time.
    timer = setTimeout(() => void go(), ms * (0.75 + Math.random() / 2));
  };

  const go = async (): Promise<void> => {
    [isLooking, isHurried] = [true, false];
    await look();
    isLooking = false;
    if (isOver) await sayGoodbye();
    else wait();
  };

  void go();

  return {
    met,
    hears(relay) {
      const other = others.get(relay);
      return other !== undefined && other.hasSpoken && !isSilent(other);
    },
    touch() {
      if (isOver || isHurried || company().length === 0) return;
      isHurried = true;
      if (!isLooking) wait();
    },
    stop() {
      if (isOver) return;
      isOver = true;
      clearTimeout(timer);
      meet();
      if (!isLooking) void sayGoodbye();
    },
  };
}
