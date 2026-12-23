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
import { followOtherTabs } from './followOtherTabs';

const loadLobby = () => import('@/ui/lobby/LobbyScreen');
const loadTable = () => import('@/ui/table/TableScreen');
const loadHands = () => import('@/ui/hands/HandsScreen');
const loadHand = () => import('@/ui/hands/HandScreen');
const loadRanges = () => import('@/ui/ranges/RangesScreen');
const loadProgress = () => import('@/ui/progress/ProgressScreen');
const loadSettings = () => import('@/ui/settings/SettingsSheet');

const Lobby = lazy(loadLobby);
const Hand = lazy(loadHand);
const SettingsSheet = lazy(loadSettings);

const SCREENS: Readonly<Record<ScreenName, ComponentType>> = {
  play: Lobby,
  table: lazy(loadTable),
  hands: lazy(loadHands),
  ranges: lazy(loadRanges),
  progress: lazy(loadProgress),
  kit: import.meta.env.DEV ? lazy(() => import('@/ui/dev/Gallery')) : Lobby,
};

const TITLES: Readonly<Record<ScreenName, string>> = { play: 'Play', table: 'Table', hands: 'Hands', ranges: 'Ranges', progress: 'Progress', kit: 'Kit' };

const TABS: readonly TabItem[] = [
  { key: 'play', label: 'Play', href: routeHref('play'), icon: <CardsIcon />, activeIcon: <CardsFilledIcon /> },
  { key: 'hands', label: 'Hands', href: routeHref('hands'), icon: <HistoryIcon />, activeIcon: <HistoryFilledIcon /> },
  { key: 'ranges', label: 'Ranges', href: routeHref('ranges'), icon: <GridIcon />, activeIcon: <GridFilledIcon /> },
  { key: 'progress', label: 'Progress', href: routeHref('progress'), icon: <ChartIcon />, activeIcon: <ChartFilledIcon /> },
];

type Entry = 'none' | 'fade' | 'push' | 'pop' | 'table';

/** How a screen arrives: tabs just change, details come from the right, the table rises. */
function entryOf(from: Route, to: Route): Entry {
  if (to.screen === from.screen && to.id === from.id) return 'none';
  if (to.screen === 'table') return 'table';
  if (to.screen === from.screen && !from.id) return 'push';
  if (to.screen === from.screen && !to.id) return 'pop';
  return 'fade';
}

const keyOf = ({ screen, id }: Route): string => `${screen}/${id ?? ''}`;

/** A phone, upright or on its side. There a single hand needs all the room, as the table does everywhere. */
const PHONE = '(max-width: 759px), (max-height: 500px)';
const isWithoutTabs = ({ screen, id }: Route, isPhone: boolean): boolean => screen === 'table' || screen === 'kit' || (screen === 'hands' && id !== null && isPhone);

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
  const [last, setLast] = useState<{ route: Route; entry: Entry }>({ route, entry: 'none' });
  if (last.route !== route) setLast({ route, entry: keyOf(last.route) === keyOf(route) ? last.entry : entryOf(last.route, route) });
  const { entry } = last;

  const [settings, setSettings] = useState<'unused' | 'open' | 'closed'>('unused');
  const shell = useMemo(() => ({ openSettings: () => setSettings('open') }), []);

  useEffect(() => {
    document.title = route.screen === 'play' ? 'Poker Trainer' : `${TITLES[route.screen]} – Poker Trainer`;
  }, [route.screen]);
  useEffect(() => followOtherTabs(), []);
  useEffect(() => {
    // Everything is small, so fetch it while nothing else happens: later taps are then instant, even offline.
    const timer = setTimeout(() => {
      for (const load of [loadTable, loadHands, loadHand, loadRanges, loadProgress, loadSettings]) load().catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  const Current = route.screen === 'hands' && route.id ? Hand : SCREENS[route.screen];
  return (
    <ShellContext value={shell}>
      <div className="app">
        <Suspense fallback={<Loading />}>
          <Fragment key={keyOf(route)}>
            <Stage entry={entry}>
              <CrashGuard stranded={route.screen === 'table'}>
                <Current />
              </CrashGuard>
            </Stage>
            <div className="app-veil" data-enter={entry} aria-hidden="true" />
          </Fragment>
        </Suspense>
        <TabBar items={TABS} current={wanted.screen} hidden={isWithoutTabs(wanted, isPhone)} />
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
    if (!this.state.failed) return this.props.children;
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
              {this.props.stranded && (
                <Button variant="plain" href={routeHref('play')}>
                  Back to Play
                </Button>
              )}
            </>
          }
        />
      </Screen>
    );
  }
}
