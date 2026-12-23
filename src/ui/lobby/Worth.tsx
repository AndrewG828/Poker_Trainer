import { formatMoney } from '@/poker/format';
import type { Cents } from '@/poker/types';
import { reload, START, todayChange, totalWorth, worthSeries } from '@/store/bankroll';
import { useStore } from '@/store/createStore';
import { Sparkline } from '@/ui/charts/Sparkline'; // alone: the other charts would come along with the first screen
import { Amount, Button, ChevronRightIcon, routeHref, toast, TrendDownIcon, TrendUpIcon, WalletIcon } from '@/ui/kit';

/** The curve shows the latest changes only. All of them together would hide what happened lately. */
const LATEST = 120;

/** Cents only distract where the number is there for orientation. */
const rounded = (amount: Cents): Cents => (Math.abs(amount) < 10_000 ? amount : Math.round(amount / 100) * 100);

/** What the player has, how today went, and the way to the numbers behind it. */
export function Worth() {
  const worth = useStore(totalWorth);
  const points = useStore(worthSeries);
  return (
    <a className="l-worth" href={routeHref('progress')}>
      <span className="l-worth-text">
        <span className="l-worth-label">
          Bankroll <ChevronRightIcon size={14} />
        </span>
        <Amount value={rounded(worth)} className="l-worth-amount" />
        <Today change={todayChange(points)} />
      </span>
      <span className="l-worth-curve">
        <Sparkline values={points.slice(-LATEST).map((point) => point.worth)} width={112} height={46} />
      </span>
    </a>
  );
}

function Today({ change }: { readonly change: Cents }) {
  if (change === 0) return <span className="l-worth-today">Play money, no change today</span>;
  const isUp = change > 0;
  return (
    <span className="l-worth-today" data-up={isUp}>
      {isUp ? <TrendUpIcon size={16} /> : <TrendDownIcon size={16} />}
      <span className="num">{formatMoney(rounded(change), { sign: true })}</span> today
    </span>
  );
}

/** Play money must never be what stops somebody from learning. */
export function topUp(): void {
  if (reload()) toast(`Back to ${formatMoney(START)}. Good luck!`, { icon: <WalletIcon /> });
}

export function TopUp() {
  return (
    <div className="l-topup k-card k-surface">
      <span className="l-topup-text">
        <span className="l-topup-title">Running low?</span>
        <span className="l-topup-detail">Fill up to {formatMoney(START)}, free and any time.</span>
      </span>
      <Button variant="tonal" onClick={topUp}>
        Top up
      </Button>
    </div>
  );
}
