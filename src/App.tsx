import { Component, Fragment, lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { useStore } from '@/store/createStore';
import { closedElsewhere } from '@/store/otherTabs';
import {
  Button,
  CardsFilledIcon,
  CardsIcon,
  ChartFilledIcon,
  ChartIcon,
  EmptyState,
  GridFilledIcon,
  GridIcon,
  HistoryFilledIcon,
  HistoryIcon,
  routeHref,
  Screen,
  ShellContext,
  Spinner,
  TabBar,
  ToastHost,
  useMediaQuery,
  useRoute,
  WarningIcon,
} from '@/ui/kit';
import type { Route, ScreenName, TabItem } from '@/ui/kit';
import { tellOfTheEnd } from '@/ui/friends/tellOfTheEnd';
import { friendsTable } from '@/ui/friends/table';
import Lobby from '@/ui/lobby/LobbyScreen'; // nearly every visit begins here, so it comes with the shell
import { loadEngine } from '@/ui/lobby/start';
import { followOtherTabs } from './followOtherTabs';
import { keepOffline } from './offline/keep';
import { warnIfNotKept } from './warnIfNotKept';
import { whenLoaded } from './whenLoaded';

const loadTable = () => import('@/ui/table/TableScreen');
const loadFriendsTable = () => import('@/ui/friends/FriendsScreen');
const loadHands = () => import('@/ui/hands/HandsScreen');
const loadHand = () => import('@/ui/hands/HandScreen');
const loadRanges = () => import('@/ui/ranges/RangesScreen');
const loadProgress = () => import('@/ui/progress/ProgressScreen');
const loadSettings = () => import('@/ui/settings/SettingsSheet');

const Hand = lazy(loadHand);
const SettingsSheet = lazy(loadSettings);

/** ms. By then the first picture stands, and whatever it still needs is on its way. */
const QUIET_MS = 1200;

/**
 * Everything is small, so it comes while nothing else happens: later taps are then instant. One after the other, because
 * the engine needs the line more. The first one that does not arrive ends it: Safari would never ask for the others again.
 */
async function fetchAhead(): Promise<void> {
  for (const load of [loadTable, loadFriendsTable, loadHands, loadHand, loadRanges, loadProgress, loadSettings]) await load();
  const { catchUp } = await import('@/ui/hands/catchUp');
  catchUp();
  if (!import.meta.env.PROD) return;
  await loadEngine(); // keeping the app asks for all of its files once more, and the first hand must not have to share the line with that
  await keepOffline();
}

const SCREENS: Readonly<Record<ScreenName, ComponentType>> = {
  play: Lobby,
  table: lazy(loadTable),
  friends: lazy(loadFriendsTable),
  hands: lazy(loadHands),
  ranges: lazy(loadRanges),
  progress: lazy(loadProgress),
  kit: import.meta.env.DEV ? lazy(() => import('@/ui/dev/Gallery')) : Lobby,
};

const TITLES: Readonly<Record<ScreenName, string>> = { play: 'Play', table: 'Table', friends: 'Friends', hands: 'Hands', ranges: 'Ranges', progress: 'Progress', kit: 'Kit' };

const TABS: readonly TabItem[] = [
  { key: 'play', label: 'Play', href: routeHref('play'), icon: <CardsIcon />, activeIcon: <CardsFilledIcon /> },
  { key: 'hands', label: 'Hands', href: routeHref('hands'), icon: <HistoryIcon />, activeIcon: <HistoryFilledIcon /> },
  { key: 'ranges', label: 'Ranges', href: routeHref('ranges'), icon: <GridIcon />, activeIcon: <GridFilledIcon /> },
  { key: 'progress', label: 'Progress', href: routeHref('progress'), icon: <ChartIcon />, activeIcon: <ChartFilledIcon /> },
];

type Entry = 'none' | 'fade' | 'push' | 'pop' | 'table';

/** With friends the way in and the table are one screen, and the address only says which table it is. */
const isWithFriends = ({ screen }: Route): boolean => screen === 'friends';
const isPlayingWithFriends = (): boolean => friendsTable.get().stage !== 'none';

/** How a screen arrives: tabs just change, details come from the right, the table rises. */
function entryOf(from: Route, to: Route): Entry {
  if (to.screen === from.screen && to.id === from.id) return 'none';
  if (to.screen === 'table') return 'table';
  if (isWithFriends(to)) return isPlayingWithFriends() ? 'table' : 'push';
  if (isWithFriends(from) && to.screen === 'play') return isPlayingWithFriends() ? 'fade' : 'pop';
  if (to.screen === from.screen && !from.id) return 'push';
  if (to.screen === from.screen && !to.id) return 'pop';
  return 'fade';
}

const keyOf = (route: Route): string => (isWithFriends(route) ? route.screen : `${route.screen}/${route.id ?? ''}`);

/** A phone, upright or on its side. There a single hand needs all the room, as the table does everywhere. */
const PHONE = '(max-width: 759px), (max-height: 500px)';
function isWithoutTabs({ screen, id }: Route, isPhone: boolean, isPlaying: boolean): boolean {
  if (screen === 'friends') return isPhone || isPlaying;
  return screen === 'table' || screen === 'kit' || (screen === 'hands' && id !== null && isPhone);
}

/** The screen to show for an address. The old one stays until the code of the new one has arrived. */
function useSettledRoute(wanted: Route): Route {
  const settled = useDeferredValue(wanted);
  // But never a table that was closed in another tab: it would go on with the one that is open there.
  const isGone = useStore(closedElsewhere) !== null && settled.screen === 'table';
  return isGone ? wanted : settled;
}

export function App() {
  const wanted = useRoute();
  const route = useSettledRoute(wanted);
  const isPhone = useMediaQuery(PHONE);
  const isPlaying = useStore(friendsTable, ({ stage }) => stage === 'open');
  const [last, setLast] = useState<{ route: Route; entry: Entry }>({ route, entry: 'none' });
  if (last.route !== route) setLast({ route, entry: keyOf(last.route) === keyOf(route) ? last.entry : entryOf(last.route, route) });
  const { entry } = last;

  const [settings, setSettings] = useState<'unused' | 'open' | 'closed'>('unused');
  const shell = useMemo(() => ({ openSettings: () => whenLoaded(loadSettings, () => setSettings('open')) }), []);

  useEffect(() => {
    document.title = route.screen === 'play' ? 'Poker Trainer' : `${TITLES[route.screen]} – Poker Trainer`;
  }, [route.screen]);
  useEffect(() => followOtherTabs(), []);
  useEffect(() => tellOfTheEnd(), []);
  useEffect(() => warnIfNotKept(shell.openSettings), [shell]);
  useEffect(() => {
    const timer = setTimeout(() => void fetchAhead().catch(() => {}), QUIET_MS);
    return () => clearTimeout(timer);
  }, []);

  const Current = route.screen === 'hands' && route.id ? Hand : SCREENS[route.screen];
  return (
    <ShellContext value={shell}>
      <div className="app">
        <Suspense fallback={<Loading />}>
          <Fragment key={keyOf(route)}>
            <Stage entry={entry}>
              <CrashGuard stranded={route.screen === 'table' || isWithFriends(route)}>
                <Current />
              </CrashGuard>
            </Stage>
            <div className="app-veil" data-enter={entry} aria-hidden="true" />
          </Fragment>
        </Suspense>
        <TabBar items={TABS} current={wanted.screen} hidden={isWithoutTabs(wanted, isPhone, isPlaying)} />
      </div>
      {settings !== 'unused' && (
        <Suspense fallback={null}>
          <SettingsSheet open={settings === 'open'} onClose={() => setSettings('closed')} />
        </Suspense>
      )}
      <ToastHost />
    </ShellContext>
  );
}

/**
 * The place of one screen. When nothing has the focus, because it was on the screen that just left, the new screen
 * takes it: Tab then starts there, and Space and the arrow keys scroll without a click first.
 */
function Stage({ entry, children }: { readonly entry: Entry; readonly children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (document.activeElement !== document.body) return;
    const target = main.current?.querySelector<HTMLElement>('[data-scroller]') ?? main.current;
    target?.focus({ preventScroll: true });
  }, []);
  return (
    <main ref={main} className="app-stage" data-enter={entry} tabIndex={-1}>
      {children}
    </main>
  );
}

function Loading() {
  return (
    <div className="app-loading">
      <Spinner size={28} label="Loading" />
    </div>
  );
}

interface CrashGuardProps {
  readonly children: ReactNode;
  /** The screen has no tab bar, so it needs another way out: loading a broken table again may well break it again. */
  readonly stranded: boolean;
}

/** Keeps a failing screen from taking the tab bar with it. A new route starts afresh, because the guard is keyed with it. */
class CrashGuard extends Component<CrashGuardProps, { readonly failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? <FailedScreen stranded={this.props.stranded} /> : this.props.children;
  }
}

/**
 * Usually it helps to load the app again. Without a connection that works only where the browser has given out its own
 * copy of the app (see src/offline). Everywhere else the rest would be lost as well, so it waits for the connection.
 */
function FailedScreen({ stranded }: Pick<CrashGuardProps, 'stranded'>) {
  const [mustWait] = useState(() => !navigator.onLine && !navigator.serviceWorker?.controller);
  useEffect(() => {
    if (!mustWait) return;
    const again = () => location.reload();
    addEventListener('online', again);
    return () => removeEventListener('online', again);
  }, [mustWait]);

  const wayHome = stranded ? (
    <Button variant="plain" href={routeHref('play')}>
      Back to Play
    </Button>
  ) : undefined;
  if (mustWait) {
    return (
      <Screen title="You are offline">
        <EmptyState icon={<WarningIcon />} title="This screen could not open" text="It tries again by itself as soon as you are connected. Your hands and your bankroll are safe." action={wayHome} />
      </Screen>
    );
  }
  return (
    <Screen title="Something broke">
      <EmptyState
        icon={<WarningIcon />}
        title="This screen could not open"
        text="Your hands and your bankroll are safe. Loading the app again usually helps."
        action={
          <>
            <Button variant="primary" onClick={() => location.reload()}>
              Load again
            </Button>
            {wayHome}
          </>
        }
      />
    </Screen>
  );
}
