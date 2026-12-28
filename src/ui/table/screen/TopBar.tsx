import { buyInOf } from '@/game/table';
import type { SessionState } from '@/game/types';
import { formatBb, formatMoney } from '@/poker/format';
import { HERO } from '@/poker/rules';
import type { Cents } from '@/poker/types';
import { useStore } from '@/store/createStore';
import { savedSession, stake } from '@/store/session';
import { settings } from '@/store/settings';
import { CardsIcon, CloseIcon, GearIcon, Glass, HintIcon, IconButton, LeaveIcon, Menu, navigate, Pill, PlusIcon, useShell, type MenuItem } from '@/ui/kit';

interface TopBarProps {
  readonly state: SessionState;
  readonly isHintOpen: boolean;
  /** Asks for the hint, or puts it away. */
  readonly onHint: () => void;
  readonly onTopUp: () => void;
  readonly onLeave: () => void;
  readonly onEndPractice: () => void;
}

/** The way out, what is being played, and the two things a player may want at any time. */
export function TopBar({ state, isHintOpen, onHint, onTopUp, onLeave, onEndPractice }: TopBarProps) {
  const { openSettings } = useShell();
  const hasKeys = useStore(settings, ({ keyboard }) => keyboard);
  return (
    <header className="ts-top">
      <LeaveMenu state={state} onTopUp={onTopUp} onLeave={onLeave} />
      {state.practice ? (
        <Pill surface="glass" className="ts-pill ts-practice" icon={<CloseIcon />} aria-label="Practice. Back to the hand" onClick={onEndPractice}>
          Practice
        </Pill>
      ) : (
        <Pill surface="glass" className="ts-pill ts-name">
          <TableName state={state} />
        </Pill>
      )}
      <Glass capsule className="ts-tools">
        <IconButton surface="plain" label="Hint" title={hasKeys ? 'Hint (H)' : 'Hint'} aria-pressed={isHintOpen} disabled={state.phase !== 'your-turn'} onClick={onHint}>
          <HintIcon />
        </IconButton>
        <IconButton surface="plain" label="Settings" onClick={openSettings}>
          <GearIcon />
        </IconButton>
      </Glass>
    </header>
  );
}

function TableName({ state: { setup, hand } }: Pick<TopBarProps, 'state'>) {
  if (!setup) return null;
  return (
    <>
      <span className="num">
        {formatMoney(setup.bb / 2)}/{formatMoney(setup.bb)}
      </span>
      {hand && <span className="ts-number">Hand {hand.config.number}</span>}
    </>
  );
}

function LeaveMenu({ state, onTopUp, onLeave }: Pick<TopBarProps, 'state' | 'onTopUp' | 'onLeave'>) {
  const chips = chipsOf(state);
  const missing = missingChips(state, chips);
  const items: MenuItem[] = [
    { label: 'Back to the lobby', detail: 'Your seat stays yours', icon: <CardsIcon />, onSelect: () => navigate('play') },
    ...(missing > 0 ? [{ label: `Top up to ${formatBb(chips + missing, state.setup!.bb)} bb`, detail: `${formatMoney(missing)} from your bankroll`, icon: <PlusIcon />, onSelect: onTopUp }] : []),
    'divider',
    { label: 'Leave the table', detail: chips > 0 ? `and cash out ${formatMoney(chips)}` : undefined, icon: <LeaveIcon />, onSelect: onLeave },
  ];
  return (
    <Menu
      label="Leave"
      width={272}
      items={items}
      trigger={
        <IconButton label="Leave" className="ts-leave">
          <LeaveIcon />
        </IconButton>
      }
    />
  );
}

/** What the player would take home now. In the middle of a hand that is what lies behind, as far as it is to be seen: the rules may know the end already. */
const chipsOf = ({ view, practice }: SessionState): Cents => (view && !practice ? view.seats[HERO].stack : stake(savedSession.get()));

/** What a full stack lacks. Chips can only be added between two hands, and tables with fresh stacks do it by themselves. */
function missingChips({ phase, setup, practice }: SessionState, chips: Cents): Cents {
  if (phase !== 'over' || !setup || setup.freshStacks || practice) return 0;
  return Math.max(0, buyInOf(setup) - chips);
}
