/** A table with friends inside one test: links that need no network, and players that say what they do. */
import { settle, StandIn, VirtualClock } from '@/game/testing';
import { seededRng } from '@/poker/cards';
import { createStore, type Store } from '@/store/createStore';
import type { Link, Lines, News, PeerId } from './link';

interface Member {
  readonly id: PeerId;
  readonly present: Store<readonly PeerId[]>;
  readonly isUp: Store<boolean>;
  readonly isTold: Store<boolean>;
  readonly isAsleep: Store<boolean>;
  readonly ears: Set<(news: News) => void>;
  told: { readonly shared: unknown; readonly secrets: Readonly<Record<PeerId, unknown>> } | null;
}

const copy = (value: unknown): unknown => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

/** Behaves like the relay, but at once. */
export class Room {
  private readonly members = new Map<PeerId, Member>();
  /** Everything that has gone to a device, as it was sent. */
  readonly sent: { readonly to: PeerId; readonly from: PeerId; readonly text: string }[] = [];

  readonly lines: Lines = {
    invitation: (code) => `https://example.org/#friends/${code}`,
    connect: (_code, key) => Promise.resolve(this.join(`peer-${key.slice(0, 8)}`)),
  };

  join(id: PeerId): Link {
    const before = this.members.get(id);
    const member: Member = { id, present: createStore<readonly PeerId[]>([id]), isUp: createStore(true), isTold: createStore(true), isAsleep: createStore(false), ears: new Set(), told: before?.told ?? null };
    this.members.set(id, member);
    this.count();
    return {
      me: id,
      present: member.present,
      isUp: member.isUp,
      isTold: member.isTold,
      isAsleep: member.isAsleep,
      tell: (shared, secrets = {}) => {
        member.told = { shared: copy(shared), secrets: copy(secrets) as Record<PeerId, unknown> };
        member.isTold.set(member.isUp.get());
        if (member.isUp.get()) for (const other of this.connected()) if (other !== member) this.bring(member, other);
      },
      hear: (listener) => {
        member.ears.add(listener);
        for (const other of this.members.values()) if (other !== member) this.bring(other, member);
        return () => member.ears.delete(listener);
      },
      leave: () => {
        member.ears.clear();
        this.cut(id);
      },
    };
  }

  ids(): readonly PeerId[] {
    return [...this.members.keys()];
  }

  cut(id: PeerId): void {
    const member = this.members.get(id);
    member?.isUp.set(false);
    member?.present.set([id]);
    this.count();
  }

  /** What happens where a quiet table costs something. */
  lull(id: PeerId): void {
    this.members.get(id)?.isAsleep.set(true);
    this.cut(id);
  }

  mend(id: PeerId): void {
    const member = this.members.get(id)!;
    member.isAsleep.set(false);
    member.isUp.set(true);
    this.count();
    for (const other of this.members.values()) {
      if (other === member) continue;
      this.bring(other, member);
      if (other.isUp.get()) this.bring(member, other);
    }
    member.isTold.set(true);
  }

  private connected(): readonly Member[] {
    return [...this.members.values()].filter(({ isUp }) => isUp.get());
  }

  private count(): void {
    const ids = this.connected().map(({ id }) => id);
    for (const { present } of this.connected()) present.set(ids);
  }

  private bring({ id, told, isUp }: Member, to: Member): void {
    if (!told || !to.isUp.get() || (!isUp.get() && to.ears.size === 0)) return;
    const news = { from: id, shared: told.shared, secret: told.secrets[to.id] };
    this.sent.push({ to: to.id, from: id, text: JSON.stringify(news) });
    for (const ear of [...to.ears]) ear(news);
  }
}

export { seededRng, settle, StandIn, VirtualClock };
