import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { sound } from '@/game/sound';
import { isCode, loadFriends } from '@/online/saved';
import { useStore } from '@/store/createStore';
import { BackIcon, Button, goBack, IconButton, navigate, parseRoute, Screen, SettingsButton, Spinner, useRoute } from '@/ui/kit';
import { codeIn } from './code';
import { Door } from './Door';
import { FriendsTable } from './FriendsTable';
import { friends } from './live';
import { Note } from './Note';
import { useFocusKept } from './useFocusKept';
import './friends.css';

const stay = (code: string | null): void => navigate({ screen: 'friends', id: code }, { replace: true });

/** Playing with friends: the way in, and once a table is open the table itself. The address always names it, so that loading the page again leads back to it. */
export default function FriendsScreen() {
  const { stage, code, session, trouble, left, canConnect } = useStore(friends);
  const { screen, id } = useRoute();
  const linked = useMemo(() => (id === null ? null : codeIn(id)), [id]);
  const asked = linked !== null && isCode(linked) ? linked : null;
  const [isFromDoor, setFromDoor] = useState(false);

  useEffect(() => {
    void friends.look();
    return friends.forgetTrouble;
  }, []);
  useFocusKept(stage);
  useEffect(() => {
    if (screen === 'friends' && stage === 'open' && asked === null) stay(code);
  }, [screen, stage, code, asked]);
  useEffect(() => {
    const follow = () => {
      const { stage: now, left: own, parted } = friends.get();
      if (asked === null || now !== 'none') return;
      const gone = parted.find((table) => table.code === asked);
      if (gone) return gone.isHost ? stay(null) : undefined;
      const { name } = loadFriends();
      setFromDoor(false);
      if (own === asked) void friends.resume();
      else if (own === null && name) void friends.join(name, asked);
    };
    const tryAgain = () => friends.get().trouble === 'no-way' && follow();
    follow();
    window.addEventListener('online', tryAgain);
    return () => window.removeEventListener('online', tryAgain);
  }, [asked]);
  useEffect(() => {
    // The address of a table that is over must not lead there again.
    if ((trouble === 'closed' || trouble === 'removed') && parseRoute(location.hash).screen === 'friends') stay(null);
  }, [trouble]);

  const leave = () => {
    friends.leave();
    navigate('play', { replace: true });
  };
  const join = (name: string, wanted: string) => {
    sound.unlock();
    setFromDoor(true);
    if (asked !== wanted) stay(null);
    void friends.join(name, wanted);
  };
  const goOn = () => {
    sound.unlock();
    setFromDoor(false);
    stay(left);
    void friends.resume();
  };

  if (stage === 'none' && screen !== 'friends') return null; // the player has just left, and the lobby is on its way
  const wantsOther = asked !== null && asked !== (code ?? left);
  if (stage === 'open' && session && !wantsOther) return <FriendsTable session={session} onLeave={leave} />;
  if (stage !== 'none' && wantsOther) {
    return (
      <Way>
        <Choice title={`You are at the table ${code}`} text={friends.get().isHost ? 'You have opened it, so it ends for everybody when you leave.' : 'You can only play at one table at a time.'}>
          <Button variant="primary" size="lg" block onClick={() => stay(code)}>
            Go back to it
          </Button>
          <Button size="lg" block onClick={() => join(loadFriends().name, asked)}>
            Leave it and join {asked}
          </Button>
        </Choice>
      </Way>
    );
  }
  if (stage === 'connecting' && !isFromDoor) {
    return (
      <Way>
        <div className="fr-connecting" role="status">
          <Spinner size={28} label="Connecting" />
          <p>
            Going to the table <b className="num">{code}</b>
          </p>
        </div>
      </Way>
    );
  }
  if (canConnect === false && !left) {
    return (
      <Way>
        <Note trouble="no-lines">
          <Button onClick={() => void friends.look()}>Look again</Button>
        </Note>
      </Way>
    );
  }
  if (left && stage === 'none') {
    const isOwn = loadFriends().table?.book != null;
    const back = (
      <Button key="back" variant={wantsOther && !isOwn ? undefined : 'primary'} size="lg" block onClick={goOn}>
        {trouble && !wantsOther ? 'Try again' : 'Go back to it'}
      </Button>
    );
    const other = wantsOther && (
      <Button key="other" variant={isOwn ? undefined : 'primary'} size="lg" block onClick={() => join(loadFriends().name, asked)}>
        Leave it and join {asked}
      </Button>
    );
    return (
      <Way>
        {trouble && <Note trouble={trouble} />}
        <Choice title={`Your table ${left}`} text={isOwn ? `You have opened it, and it goes on as soon as you are back.${wantsOther ? ' If you leave, it ends for everybody.' : ''}` : 'Your seat is kept for a while.'}>
          {isOwn ? [back, other] : [other, back]}
          {!wantsOther && trouble !== 'in-use' && (
            <Button size="lg" block onClick={leave}>
              {isOwn ? 'End it' : 'Leave it'}
            </Button>
          )}
        </Choice>
      </Way>
    );
  }
  return (
    <Way>
      <Door
        trouble={trouble}
        invited={asked}
        isBusy={stage === 'connecting'}
        onJoin={join}
        onOpen={(name, setup) => {
          sound.unlock();
          setFromDoor(true);
          stay(null);
          void friends.open(name, setup);
        }}
      />
    </Way>
  );
}

/** The frame of everything on the way to a table. */
function Way({ children }: { readonly children: ReactNode }) {
  const back = () => {
    friends.cancel();
    goBack('play');
  };
  return (
    <Screen
      title="Friends"
      className="fr"
      leading={
        <IconButton label="Back" onClick={back}>
          <BackIcon />
        </IconButton>
      }
      trailing={<SettingsButton />}
    >
      <div className="fr-way">{children}</div>
    </Screen>
  );
}

function Choice({ title, text, children }: { readonly title: string; readonly text: string; readonly children: ReactNode }) {
  return (
    <section className="fr-choice">
      <h2>{title}</h2>
      <p>{text}</p>
      {children}
    </section>
  );
}
