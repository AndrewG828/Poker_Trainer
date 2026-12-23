import type { ReactNode } from 'react';
import { buyInOf } from '@/game/table';
import { parseCards } from '@/poker/cards';
import { formatMoney } from '@/poker/format';
import { worthSeries } from '@/store/bankroll';
import { ROSTER } from '@/store/bots';
import { savedSession } from '@/store/session';
import { CardRow, PlayingCard, TILE_BELOW } from '@/ui/cards';
import { Button, GradeBadge, Screen, useElementSize } from '@/ui/kit';
import { chairsFor } from './seats';
import { FIRST_TABLE, lastSetup, stakesName } from './setup';
import { TableDrawing } from './TableDrawing';

/** Nothing was ever chosen, opened or played in this browser. */
export const isFirstVisit = (): boolean => lastSetup.read() === null && savedSession.get() === null && worthSeries.get().length < 2;

const HAND = parseCards('As Ks');
const FLOP = parseCards('Qs 7s 2d');
const GUESTS = ROSTER.filter(({ style }) => style === 'adaptive').map((bot) => bot.colors);

interface WelcomeProps {
  readonly tools: ReactNode;
  readonly onStart: () => void;
  readonly onChoose: () => void;
}

/** What somebody sees who has never been here: a table with a hand on it, one sentence, one button. */
export function Welcome({ tools, onStart, onChoose }: WelcomeProps) {
  const { players, bb } = FIRST_TABLE;
  return (
    <Screen title="Play" compact className="l l-welcome" trailing={tools}>
      <div className="l-hello">
        <Scene />
        <div className="l-hello-text">
          <h2>Poker Trainer</h2>
          <p>Play near-perfect bots, and learn from every hand.</p>
          <Button variant="primary" size="lg" block onClick={onStart}>
            Sit down · {formatMoney(buyInOf(FIRST_TABLE))}
          </Button>
          <p className="l-hello-price">
            {players} players at {stakesName(bb)}. All of it is play money.
          </p>
          <Button variant="plain" onClick={onChoose}>
            Choose the table myself
          </Button>
        </div>
      </div>
    </Screen>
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
