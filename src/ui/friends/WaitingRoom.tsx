import { useState } from 'react';
import { sound } from '@/game/sound';
import type { Company } from '@/game/types';
import { useStore } from '@/store/createStore';
import { Glass, IconButton, LeaveIcon, Screen, Section, SettingsButton } from '@/ui/kit';
import { Invite } from './Invite';
import { LeaveFriends } from './LeaveFriends';
import { friends } from './live';
import { People } from './People';
import { canDeal, filling, hostOf, interruption, listed, meIn, whoIsHere } from './words';

interface WaitingRoomProps {
  readonly company: Company;
  readonly onLeave: () => void;
}

/** Before the first hand: how others get here, who is here already, and the button that begins. */
export function WaitingRoom({ company, onLeave }: WaitingRoomProps) {
  const invitation = useStore(friends, (now) => now.invitation);
  const [isLeaving, setLeaving] = useState(false);
  const { code, people, setup, hasBegun } = company;
  const me = meIn(company);
  const isHost = me?.isHost ?? false;
  const depth = `Everybody starts with ${setup.depth} big blinds.`;
  const leave = () => (people.length > 1 && isHost ? setLeaving(true) : onLeave());
  return (
    <Screen
      title="Friends"
      compact
      className="fr fr-room"
      leading={
        <IconButton label="Leave" onClick={leave}>
          <LeaveIcon />
        </IconButton>
      }
      trailing={<SettingsButton />}
      overlay={
        <>
          <div className="fr-edge" />
          <div className="fr-dock">{isHost && me?.place !== 'next' ? <Deal company={company} /> : <p role="status">{me && waitingWords(company)}</p>}</div>
          <p className="sr-only" role="status">
            {whoIsHere(company)}
          </p>
        </>
      }
    >
      <div className="fr-columns">
        <Invite code={code} invitation={invitation} />
        <Section title="At the table" footer={hasBegun ? depth : `${filling(company)} ${depth}`}>
          <People people={people} onRemove={isHost ? friends.remove : undefined} />
        </Section>
      </div>
      <LeaveFriends open={isLeaving} company={company} onClose={() => setLeaving(false)} onLeave={onLeave} />
    </Screen>
  );
}

function Deal({ company }: Pick<WaitingRoomProps, 'company'>) {
  const isPossible = company.isConnected && canDeal(company);
  const start = () => {
    if (!isPossible) return;
    sound.unlock();
    friends.deal();
  };
  const note = interruption(company) ?? (isPossible ? null : 'Waiting for the first friend');
  return (
    <Glass as="button" type="button" capsule prominent={isPossible} k={0.7} interactive className="fr-deal" disabled={!isPossible && !company.isAsleep} onClick={start}>
      <span>Deal</span>
      {note && <small>{note}</small>}
    </Glass>
  );
}

function waitingWords(company: Company): string {
  const place = meIn(company)?.place;
  const host = hostOf(company)?.name ?? 'the dealer';
  const cut = interruption(company);
  if (cut) return cut;
  if (place === 'waiting') return 'Every seat is taken. You get the next one that is free.';
  if (place === 'next') return 'A hand is being played. You are in from the next one.';
  if (!company.hasBegun) return `Waiting for ${host} to deal`;
  return company.waitingFor.length > 0 ? `You are in from the next hand. Waiting for ${listed(company.waitingFor, 2)}` : 'The next hand is coming';
}
