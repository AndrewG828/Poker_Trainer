import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { buyInOf } from '@/game/table';
import { canReload, totalWorth } from '@/store/bankroll';
import { useStore } from '@/store/createStore';
import { savedSession } from '@/store/session';
import { changeSettings } from '@/store/settings';
import type { TableSetup } from '@/store/types';
import { IconButton, QuestionIcon, Screen, SettingsButton, toast, useMediaQuery } from '@/ui/kit';
import { friendsTable } from '@/ui/friends/table';
import { whenLoaded } from '@/whenLoaded';
import { CoachCard } from './CoachCard';
import { FriendsCard } from './FriendsCard';
import { SavedTable } from './SavedTable';
import { SeatPicker } from './SeatPicker';
import { DEPTHS, FIRST_TABLE, lastSetup, moneyFor, payable, STAKES } from './setup';
import { SetupList } from './SetupList';
import { SitDown, WithFriends } from './SitDown';
import { goOn, isLeaving, sitDown, warmUp } from './start';
import { FirstHand, isFirstVisit, Welcome } from './Welcome';
import { TopUp, topUp, Worth } from './Worth';
import './lobby.css';

const loadHelp = () => import('@/ui/help/HelpSheet');
const HelpSheet = lazy(loadHelp);

/** The table on the left, everything else on the right. lobby.css asks the same question. */
const COLUMNS = '(min-width: 900px), (min-width: 760px) and (max-height: 500px)';
const LOW = '(max-height: 500px)';
/** Here an open table and the drawn one together leave no room for a button that floats. */
const TIGHT = '(max-height: 600px)';

/** ms. After that long without an answer a tap seems to have got lost, so the button says what it is doing. */
const PATIENCE_MS = 300;

/** Buys in and goes. A second tap must not open a second table: the blinds of the first one would be lost. */
function useSitDown(): [start: (setup: TableSetup) => void, isWaiting: boolean] {
  const isBusy = useRef(false);
  const [isWaiting, setWaiting] = useState(false);
  const start = (setup: TableSetup) => {
    if (isBusy.current || isLeaving()) return;
    isBusy.current = true;
    const timer = setTimeout(() => setWaiting(true), PATIENCE_MS);
    sitDown(setup)
      .catch((error: unknown) => toast(error instanceof Error ? error.message : 'This table could not be opened. Please try again.'))
      .finally(() => {
        clearTimeout(timer);
        setWaiting(false);
        isBusy.current = false;
      });
  };
  return [start, isWaiting];
}

export default function LobbyScreen() {
  const [isNew, setNew] = useState(isFirstVisit);
  const hasFriends = useStore(friendsTable, ({ stage, left }) => stage !== 'none' || left !== null);
  const [help, setHelp] = useState<'unused' | 'open' | 'closed'>('unused');
  const isLow = useMediaQuery(LOW);
  const [start, isWaiting] = useSitDown();
  useEffect(warmUp, []);
  const hasChosen = useRef(false);
  useEffect(() => {
    if (hasChosen.current) document.querySelector<HTMLElement>('.l [data-scroller]')?.focus({ preventScroll: true });
  }, [isNew]);

  const openHelp = () => whenLoaded(loadHelp, () => setHelp('open'));
  const learn = () => {
    changeSettings({ level: 'beginner' });
    openHelp();
  };
  const choose = () => {
    lastSetup.write(FIRST_TABLE); // whoever has seen the setup once has arrived
    hasChosen.current = true;
    setNew(false);
  };

  const tools = (
    <>
      <IconButton label="How it works" onClick={openHelp}>
        <QuestionIcon />
      </IconButton>
      <SettingsButton />
    </>
  );
  return (
    <>
      {isNew && !hasFriends ? (
        <Welcome tools={tools} waiting={isWaiting} onStart={() => start(FIRST_TABLE)} onLearn={learn} onChoose={choose} />
      ) : (
        <Setup tools={tools} compact={isLow} waiting={isWaiting} onStart={start} />
      )}
      {help !== 'unused' && (
        <Suspense fallback={null}>
          <HelpSheet open={help === 'open'} onClose={() => setHelp('closed')} afterBasics={isNew && <FirstHand waiting={isWaiting} onStart={() => start(FIRST_TABLE)} />} />
        </Suspense>
      )}
    </>
  );
}

interface SetupProps {
  readonly tools: ReactNode;
  readonly compact: boolean;
  readonly waiting: boolean;
  readonly onStart: (setup: TableSetup) => void;
}

function Setup({ tools, compact, waiting, onStart }: SetupProps) {
  const hasColumns = useMediaQuery(COLUMNS);
  const isTight = useMediaQuery(TIGHT);
  const worth = useStore(totalWorth);
  const open = useStore(savedSession);
  const { stage, left } = useStore(friendsTable);
  /** One brain plays all the bots, so there is one table at a time. The one that was left here can wait. */
  const isElsewhere = stage !== 'none';
  const hasFriends = isElsewhere || left !== null;
  const money = useMemo(() => moneyFor(worth, open), [worth, open]);
  // The wish is kept even when the money is short for a while: after a top-up it counts again.
  const [wish, setWish] = useState(() => lastSetup.read() ?? FIRST_TABLE);
  const possible = useMemo(() => payable(wish, money), [wish, money]);
  const setup = possible ?? { ...wish, bb: STAKES[0], depth: DEPTHS[0] };
  // The way back to an open table matters more than a new one, so there the button waits below the seats.
  const isFloating = !hasColumns && !(isTight && (open || hasFriends));

  const change = (changes: Partial<TableSetup>) => {
    const next = { ...wish, ...changes };
    setWish(next);
    lastSetup.write(next);
  };

  const seats = (
    <section className="l-new" aria-label="New table">
      {open && <h2>New table</h2>}
      <SeatPicker setup={setup} onChange={(players) => change({ players })} />
    </section>
  );
  const button = (
    <div className="l-ways">
      <SitDown
        price={possible && buyInOf(possible)}
        open={open}
        isSecond={open !== null || hasFriends}
        floating={isFloating}
        waiting={waiting}
        onPress={() => (possible ? onStart(possible) : topUp())}
      />
      {!hasFriends && <WithFriends floating={isFloating} />}
    </div>
  );
  const standing = (
    <>
      <Worth />
      {possible && canReload() && <TopUp />}
      {hasFriends && <FriendsCard />}
      {open && <SavedTable table={open} isSecond={hasFriends} onContinue={goOn} />}
    </>
  );
  const list = (
    <>
      <SetupList setup={setup} money={money} onChange={change} />
      <CoachCard />
    </>
  );
  const dock = (
    <>
      <div className="l-edge" />
      <div className="l-dock">{button}</div>
    </>
  );
  if (isElsewhere) {
    return (
      <Screen title="Play" className="l" compact={compact} trailing={tools}>
        <Worth />
        <FriendsCard />
        {open && <p className="l-later">Your own table waits until you have left your friends.</p>}
        <CoachCard />
      </Screen>
    );
  }
  return (
    <Screen title="Play" className="l" compact={compact} trailing={tools} overlay={isFloating ? dock : undefined}>
      {hasColumns ? (
        <div className="l-columns">
          <div className="l-main">
            {seats}
            {button}
          </div>
          <div className="l-side">
            {standing}
            {list}
          </div>
        </div>
      ) : (
        <>
          {standing}
          {seats}
          {!isFloating && button}
          {list}
        </>
      )}
    </Screen>
  );
}
