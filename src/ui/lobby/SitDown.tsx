import { useEffect, useRef, useState } from 'react';
import { formatMoney } from '@/poker/format';
import type { Cents } from '@/poker/types';
import { START } from '@/store/bankroll';
import type { SavedSession } from '@/store/types';
import { Button, Glass, PeopleIcon, routeHref } from '@/ui/kit';
import { chipsInPot } from './setup';
import { ON_THE_WAY } from './start';

/** How long the question stays before the button is itself again. */
const ASK_MS = 4000;
/** Two taps within this time are one double tap. After the first the button may already mean something else. */
const DOUBLE_TAP_MS = 500;

interface SitDownProps {
  /** What the table costs, or null when the money is not enough for any. Then the button fills it up. */
  readonly price: Cents | null;
  /** The table that is still open. Sitting down somewhere else closes it. */
  readonly open: SavedSession | null;
  /** Another table comes first, so this one steps back. */
  readonly isSecond: boolean;
  readonly onPress: () => void;
  /** Pressed, and the table is still loading. */
  readonly waiting: boolean;
  /** Hovers over the content as glass. Otherwise it stands in its column. */
  readonly floating: boolean;
}

/**
 * The way to a new table, with the price on it. While another table is open that one is what the player most likely
 * wants, so this button steps back. In the middle of a hand it asks once more, in place, because chips are lost.
 */
export function SitDown({ price, open, isSecond, onPress, waiting, floating }: SitDownProps) {
  const lost = open ? chipsInPot(open) : 0;
  const [asks, setAsks] = useState(false);
  const pressedAt = useRef(-Infinity);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const press = () => {
    if (performance.now() - pressedAt.current < DOUBLE_TAP_MS) return;
    pressedAt.current = performance.now();
    if (price !== null && lost > 0 && !asks) {
      setAsks(true);
      timer.current = window.setTimeout(() => setAsks(false), ASK_MS);
      return;
    }
    clearTimeout(timer.current);
    setAsks(false);
    onPress();
  };

  const wordsFor = (): { readonly label: string; readonly note?: string } => {
    if (waiting) return { label: ON_THE_WAY };
    if (price === null) return { label: `Fill up to ${formatMoney(START)}`, note: 'Free, it is play money' };
    if (asks) return { label: 'Give up the hand?', note: `${formatMoney(lost)} stays in the pot. Tap again to go.` };
    if (open) return { label: `New table · ${formatMoney(price)}`, note: 'Cashes out your open table first' };
    return { label: `Sit down · ${formatMoney(price)}` };
  };
  const { label, note } = wordsFor();
  if (!floating) {
    return (
      <Button variant={isSecond ? 'tonal' : 'primary'} size="lg" block className="l-sit" detail={note} onClick={press}>
        {label}
      </Button>
    );
  }
  return (
    <Glass as="button" type="button" capsule prominent={!isSecond} k={0.7} interactive className="l-sit l-sit-float" onClick={press}>
      <span className="l-sit-label">{label}</span>
      {note && <span className="l-sit-note">{note}</span>}
    </Glass>
  );
}

/** The other way to play, beside the table for one. */
export function WithFriends({ floating }: Pick<SitDownProps, 'floating'>) {
  const link = { href: routeHref('friends'), 'aria-label': 'Play with friends' };
  if (!floating) {
    return (
      <Button size="lg" className="l-with" icon={<PeopleIcon size={20} />} {...link}>
        Friends
      </Button>
    );
  }
  return (
    <Glass as="a" capsule k={0.7} interactive className="l-with l-with-float" {...link}>
      <PeopleIcon size={20} />
      <span>Friends</span>
    </Glass>
  );
}
