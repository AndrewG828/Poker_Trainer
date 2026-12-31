import type { ReactNode } from 'react';
import { buyInOf } from '@/game/table';
import { parseCards } from '@/poker/cards';
import { formatMoney } from '@/poker/format';
import { worthSeries } from '@/store/bankroll';
import { ROSTER } from '@/store/bots';
import { useStore } from '@/store/createStore';
import { savedSession } from '@/store/session';
import { settings } from '@/store/settings';
import { CardRow, PlayingCard, TILE_BELOW } from '@/ui/cards';
import { Button, GradeBadge, Screen, useElementSize } from '@/ui/kit';
import { chairsFor } from './seats';
import { WithFriends } from './SitDown';
import { FIRST_TABLE, lastSetup, stakesName } from './setup';
import { ON_THE_WAY } from './start';
import { TableDrawing } from './TableDrawing';

/** Nothing was ever chosen, opened or played in this browser. */
export const isFirstVisit = (): boolean => lastSetup.read() === null && savedSession.get() === null && worthSeries.get().length < 2;

const HAND = parseCards('As Ks');
const FLOP = parseCards('Qs 7s 2d');
const GUESTS = ROSTER.filter(({ style }) => style === 'adaptive').map((bot) => bot.colors);

interface StartProps {
  /** Pressed, and the table is still loading. */
  readonly waiting: boolean;
  readonly onStart: () => void;
}

function Start({ waiting, onStart }: StartProps) {
  return (
    <Button variant="primary" size="lg" block onClick={onStart}>
      {waiting ? ON_THE_WAY : `Sit down · ${formatMoney(buyInOf(FIRST_TABLE))}`}
    </Button>
  );
}

interface WelcomeProps extends StartProps {
  readonly tools: ReactNode;
  /** For somebody who has never played: the rules first. */
  readonly onLearn: () => void;
  readonly onChoose: () => void;
}

/** What somebody sees who has never been here: a table with a hand on it, one sentence, one button. */
export function Welcome({ tools, waiting, onStart, onLearn, onChoose }: WelcomeProps) {
  const { players, bb } = FIRST_TABLE;
  return (
    <Screen title="Play" compact className="l l-welcome" trailing={tools}>
      <div className="l-hello">
        <Scene />
        <div className="l-hello-text">
          <h2>Poker Trainer</h2>
          <p>Play near-perfect bots, and learn from every hand.</p>
          <div className="l-ways">
            <Start waiting={waiting} onStart={onStart} />
            <WithFriends floating={false} />
          </div>
          <p className="l-hello-price">
            {players} players at {stakesName(bb)}. All of it is play money.
          </p>
          <div className="l-hello-ways">
            <Button variant="plain" onClick={onLearn}>
              I am new to poker
            </Button>
            <Button variant="plain" onClick={onChoose}>
              Choose the table
            </Button>
          </div>
        </div>
      </div>
    </Screen>
  );
}

/** At the end of the rules, so that nobody has to find the way back to the first hand. */
export function FirstHand(start: StartProps) {
  const isPlain = useStore(settings, ({ level }) => level === 'beginner');
  return (
    <div className="l-first">
      <p>
        That is enough for the first hand. The coach explains the rest while you play{isPlain && ', in plain words. You can change that in Settings'}.
      </p>
      <Start {...start} />
    </div>
  );
}

/** What it is about, in one picture: a hand at a table, and what the coach says about it. The cards grow with the table. */
function Scene() {
  const [ref, { width }] = useElementSize<HTMLDivElement>();
  return (
    <div className="l-scene" aria-hidden="true">
      <div ref={ref} className="l-scene-table">
        <TableDrawing taken={chairsFor(FIRST_TABLE.players)} colors={GUESTS} />
        {width > 0 && (
          <>
            <CardRow cards={FLOP} width={Math.max(TILE_BELOW, Math.round(width * 0.125))} className="l-flop" />
            <div className="l-hand">
              {HAND.map((card) => (
                <PlayingCard key={card} card={card} width={Math.round(width * 0.19)} decorative />
              ))}
            </div>
          </>
        )}
        <div className="l-verdict">
          <GradeBadge grade="best">Good call</GradeBadge>
          <span className="l-verdict-text">Needed 25%, had 46%</span>
        </div>
      </div>
    </div>
  );
}
