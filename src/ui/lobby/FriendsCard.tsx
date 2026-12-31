import { useState } from 'react';
import { loadFriends } from '@/online/saved';
import { useStore } from '@/store/createStore';
import { friendsTable } from '@/ui/friends/table';
import { Button, PlayIcon } from '@/ui/kit';
import { goToFriends, leaveFriends } from './start';

/** The table with friends that is open, or that was left. It comes before every other table: people are waiting there. */
export function FriendsCard() {
  const { stage, code, isHost, left, trouble } = useStore(friendsTable);
  const isOwn = isHost || (stage === 'none' && loadFriends().table?.book != null);
  const [isAsked, setAsked] = useState(false);
  const isOpen = stage !== 'none';
  const name = code || left;
  if (isAsked) {
    return (
      <section className="l-saved l-friends" aria-label="Your table with friends">
        <div className="l-saved-text">
          <h2>{isOwn ? 'End the table for everybody?' : 'Leave the table?'}</h2>
          <p className="l-friends-note">{isOwn ? 'You have opened it, and without you nobody can go on.' : 'Your chips there are gone then.'}</p>
        </div>
        <div className="l-friends-ways">
          <Button onClick={() => setAsked(false)}>Stay</Button>
          <Button variant="danger" onClick={leaveFriends}>
            {isOwn ? 'End it' : 'Leave'}
          </Button>
        </div>
      </section>
    );
  }
  return (
    <section className="l-saved l-friends" aria-label="Your table with friends">
      <div className="l-saved-text">
        <h2>Your table with friends</h2>
        <p className="l-friends-note">
          {name && <b className="num">{name}</b>} {isOpen ? 'It stays open.' : trouble === 'in-use' ? 'It is open in another tab.' : 'You can go back to it.'}
        </p>
      </div>
      <div className="l-friends-ways">
        <Button onClick={() => setAsked(true)}>Leave</Button>
        <Button variant="primary" icon={<PlayIcon size={16} />} onClick={() => goToFriends(name || null)}>
          Go back
        </Button>
      </div>
    </section>
  );
}
