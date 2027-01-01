/** How the devices at one table reach each other. The game only knows this; what is behind it depends on the page. */
import type { Readable } from '@/store/createStore';

/** Somebody at the table, as the others know them. The same key always gives the same one. */
export type PeerId = string;

export interface News {
  readonly from: PeerId;
  /** What everybody at the table hears. It comes from another device, so it can be anything. */
  readonly shared: unknown;
  /** What was meant for this device alone. Undefined when there was nothing. */
  readonly secret: unknown;
}

export interface Link {
  readonly me: PeerId;
  /** Everybody who is connected right now, this device included. */
  readonly present: Readable<readonly PeerId[]>;
  /** False while the connection is lost. It comes back by itself, and then what was told last is told again. */
  readonly isUp: Readable<boolean>;
  /** False until what was told last is on its way to the others. */
  readonly isTold: Readable<boolean>;
  /** True when the connection was put down because nothing happened for a long time. It comes back as soon as the player does anything. */
  readonly isAsleep: Readable<boolean>;
  /**
   * Tells the others how things stand: `shared` to all of them, and each secret to nobody but the one it is for. It takes
   * the place of what was told before. Whoever comes later hears the latest, and what lies in between may get lost, so
   * it always has to be everything and never just what is new.
   */
  tell(shared: unknown, secrets?: Readonly<Record<PeerId, unknown>>): void;
  /** Hears what the others tell, beginning with the latest of everybody who has told something already. Never something older after something newer. Returns the function that stops it. */
  hear(listener: (news: News) => void): () => void;
  /** The others see at once that this device is gone. */
  leave(): void;
}

/** What `Lines.connect` fails with when another page is at the table with the same key. */
export const KEY_IN_USE = 'This key is in use on another page.';

export interface Lines {
  /** The address that leads straight to a table, or null where friends have to type the code. */
  invitation(code: string): string | null;
  /** `key` is a secret of this device. Rejects when there is no way through, or with `KEY_IN_USE`. */
  connect(code: string, key: string): Promise<Link>;
}

declare global {
  interface Window {
    /** A page the app is embedded in can bring lines of its own. */
    tableLines?: Promise<Lines | null>;
  }
}
