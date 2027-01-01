import { buyInOf } from '@/game/table';
import type { Company, SessionState } from '@/game/types';
import { formatBb, formatMoney } from '@/poker/format';
import { HERO } from '@/poker/rules';
import type { Cents } from '@/poker/types';
import { useStore } from '@/store/createStore';
import { savedSession, stake } from '@/store/session';
import { settings } from '@/store/settings';
import { meIn } from '@/ui/friends/words';
import { CardsIcon, CloseIcon, GearIcon, Glass, HintIcon, IconButton, LeaveIcon, Menu, navigate, PeopleIcon, Pill, PlusIcon, Spinner, useShell, type MenuItem } from '@/ui/kit';

interface TopBarProps {
  readonly state: SessionState;
  readonly isHintOpen: boolean;
  /** Asks for the hint, or puts it away. */
  readonly onHint: () => void;
  readonly onTopUp: () => void;
  readonly onLeave: () => void;
  readonly onEndPractice: () => void;
  /** Shows who is at a table with friends. */
  readonly onPeople: () => void;
}

/** The way out, what is being played, and the two things a player may want at any time. */
export function TopBar({ state, isHintOpen, onHint, onTopUp, onLeave, onEndPractice, onPeople }: TopBarProps) {
  const { openSettings } = useShell();
  const hasKeys = useStore(settings, ({ keyboard }) => keyboard);
  const { company } = state;
  return (
    <header className="ts-top">
      <LeaveMenu state={state} onTopUp={onTopUp} onLeave={onLeave} />
      {state.practice ? (
        <Pill surface="glass" className="ts-pill ts-practice" icon={<CloseIcon />} aria-label="Practice. Back to the hand" onClick={onEndPractice}>
          Practice
        </Pill>
      ) : company ? (
        <CompanyPill company={company} onPeople={onPeople} />
      ) : (
        <Pill surface="glass" className="ts-pill ts-name">
          <TableName state={state} />
        </Pill>
      )}
      <Glass capsule className="ts-tools">
        {(!company || company.setup.hints) && (
          <IconButton surface="plain" label="Hint" title={hasKeys ? 'Hint (H)' : 'Hint'} aria-pressed={isHintOpen} disabled={state.phase !== 'your-turn'} onClick={onHint}>
            <HintIcon />
          </IconButton>
        )}
        <IconButton surface="plain" label="Settings" onClick={openSettings}>
          <GearIcon />
        </IconButton>
      </Glass>
    </header>
  );
}

/** The code, for whoever still wants to come, and who is here. When the line is cut it says so, at a place that is always in sight. */
function CompanyPill({ company, onPeople }: { readonly company: Company; readonly onPeople: () => void }) {
  const cut = company.isAsleep ? 'Paused' : !company.isConnected ? 'Connecting…' : !company.isHostHere ? 'The table waits' : null;
  return (
    <Pill surface="glass" className="ts-pill ts-name ts-company" icon={cut ? <Spinner size={16} label="" /> : <PeopleIcon size={18} />} aria-label={`${cut ?? `Table ${company.code}`}. Who is here`} onClick={onPeople}>
      {cut ?? <span className="num">{company.code}</span>}
    </Pill>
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
  const { company } = state;
  const chips = company ? 0 : chipsOf(state);
  const missing = company ? 0 : missingChips(state, chips);
  const items: MenuItem[] = [
    { label: 'Back to the lobby', detail: company ? 'The table goes on without you' : 'Your seat stays yours', icon: <CardsIcon />, onSelect: () => navigate('play') },
    ...(missing > 0 ? [{ label: `Top up to ${formatBb(chips + missing, state.setup!.bb)} bb`, detail: `${formatMoney(missing)} from your bankroll`, icon: <PlusIcon />, onSelect: onTopUp }] : []),
    'divider',
    { label: 'Leave the table', detail: company && meIn(company)?.isHost ? 'and end it for everybody' : chips > 0 ? `and cash out ${formatMoney(chips)}` : undefined, icon: <LeaveIcon />, onSelect: onLeave },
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
