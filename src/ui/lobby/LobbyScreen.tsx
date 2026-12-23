import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { buyInOf } from '@/game/table';
import { canReload, totalWorth } from '@/store/bankroll';
import { useStore } from '@/store/createStore';
import { savedSession } from '@/store/session';
import type { TableSetup } from '@/store/types';
import { IconButton, QuestionIcon, Screen, SettingsButton, toast, useMediaQuery } from '@/ui/kit';
import { CoachCard } from './CoachCard';
import { SavedTable } from './SavedTable';
import { SeatPicker } from './SeatPicker';
import { DEPTHS, FIRST_TABLE, lastSetup, moneyFor, payable, STAKES } from './setup';
import { SetupList } from './SetupList';
import { SitDown } from './SitDown';
import { goOn, isLeaving, sitDown, warmUp } from './start';
import { isFirstVisit, Welcome } from './Welcome';
import { TopUp, topUp, Worth } from './Worth';
import './lobby.css';

const HelpSheet = lazy(() => import('@/ui/help/HelpSheet'));

/** The table on the left, everything else on the right. lobby.css asks the same question. */
const COLUMNS = '(min-width: 900px), (min-width: 760px) and (max-height: 500px)';
const LOW = '(max-height: 500px)';

/** Buys in and goes. A second tap must not open a second table: the blinds of the first one would be lost. */
function useSitDown(): (setup: TableSetup) => void {
  const isBusy = useRef(false);
  return (setup) => {
    if (isBusy.current || isLeaving()) return;
    isBusy.current = true;
    sitDown(setup)
      .catch((error: unknown) => toast(error instanceof Error ? error.message : 'This table could not be opened. Please try again.'))
      .finally(() => {
        isBusy.current = false;
      });
  };
}

export default function LobbyScreen() {
  const [isNew, setNew] = useState(isFirstVisit);
  const [help, setHelp] = useState<'unused' | 'open' | 'closed'>('unused');
  const isLow = useMediaQuery(LOW);
  const start = useSitDown();
  useEffect(warmUp, []);

  const choose = () => {
    lastSetup.write(FIRST_TABLE); // whoever has seen the setup once has arrived
    setNew(false);
  };

  const tools = (
    <>
      <IconButton label="How it works" onClick={() => setHelp('open')}>
        <QuestionIcon />
      </IconButton>
      <SettingsButton />
    </>
  );
  return (
    <>
      {isNew ? (
        <Welcome tools={tools} onStart={() => start(FIRST_TABLE)} onChoose={choose} />
      ) : (
        <Setup tools={tools} compact={isLow} onStart={start} />
      )}
      {help !== 'unused' && (
        <Suspense fallback={null}>
          <HelpSheet open={help === 'open'} onClose={() => setHelp('closed')} />
        </Suspense>
      )}
    </>
  );
}

interface SetupProps {
  readonly tools: ReactNode;
  readonly compact: boolean;
  readonly onStart: (setup: TableSetup) => void;
}

function Setup({ tools, compact, onStart }: SetupProps) {
  const hasColumns = useMediaQuery(COLUMNS);
  const worth = useStore(totalWorth);
  const open = useStore(savedSession);
  const money = useMemo(() => moneyFor(worth, open), [worth, open]);
  // The wish is kept even when the money is short for a while: after a top-up it counts again.
  const [wish, setWish] = useState(() => lastSetup.read() ?? FIRST_TABLE);
  const possible = useMemo(() => payable(wish, money), [wish, money]);
  const setup = possible ?? { ...wish, bb: STAKES[0], depth: DEPTHS[0] };
  // On a low screen the button would hover right over "Continue", which matters more. Then it waits below the seats.
  const isFloating = !hasColumns && !(compact && open);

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
    <SitDown
      price={possible && buyInOf(possible)}
      open={open}
      floating={isFloating}
      onPress={() => (possible ? onStart(possible) : topUp())}
    />
  );
  const standing = (
    <>
      <Worth />
      {possible && canReload() && <TopUp />}
      {open && <SavedTable table={open} onContinue={goOn} />}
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
