import { memo, useLayoutEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { positions } from '@/poker/rules';
import { SEAT_NAMES } from '@/poker/seatNames';
import { PlayingCard } from '@/ui/cards';
import { EASE, FADE_MS, prefersStill, useElementSize } from '@/ui/kit';
import { betsAfter, lastOf, potAfter, type Step, stepsOf } from '../line';
import { lookOf } from '../look';
import { size } from '../words';
import type { Deal } from './deal';
import { placesFor } from './places';

/** The size in px for which everything was drawn. */
const DRAWN = { width: 358, height: 236 };
const CARD_WIDTH = 58;
const BACK_WIDTH = 13;
/** On a low table the cards give way first: everything else is hardly readable already. */
const cardWidth = (scale: number, height: number): number => Math.max(30, Math.round(Math.min(CARD_WIDTH * scale, height / 4)));

/**
 * The table in miniature: who did what, what lies in front of whom, and the
 * player's two cards. A picture only, the sentence below it says the same.
 */
export const Scene = memo(function Scene({ trail, cards }: Pick<Deal, 'trail' | 'cards'>) {
  const [box, { width, height }] = useElementSize<HTMLDivElement>();
  const scene = useRef<HTMLDivElement>(null);
  const isMeasured = width > 0;

  useLayoutEffect(() => {
    if (isMeasured && scene.current) return dealIn(scene.current);
  }, [trail, cards, isMeasured]);

  const node = lastOf(trail);
  const seats = positions(node.players);
  const hero = seats.findIndex((seat) => seat === node.position);
  const steps = stepsOf(trail);
  const bets = betsAfter(trail);
  const scale = Math.min(1.5, Math.max(0.84, Math.min(width / DRAWN.width, height / DRAWN.height)));
  const own = bets[seats[hero]];

  return (
    <div ref={box} className="r-scene" aria-hidden="true">
      {isMeasured && (
        <div ref={scene} className="r-scene-room" style={{ '--u': scale } as CSSProperties}>
          <div className="r-rail">
            <div className="r-felt" />
          </div>
          <span className="r-pot">
            Pot <b>{size(potAfter(trail))} bb</b>
          </span>
          {placesFor(node.players).map(({ x, y, betX, betY }, i) => {
            const seat = seats[(hero + 1 + i) % seats.length];
            const turn = steps.findLastIndex((step) => step.seat === seat);
            const step = steps.at(turn);
            const bet = bets[seat];
            return (
              <div key={seat}>
                <Chair seat={SEAT_NAMES[seat].short} step={turn < 0 ? undefined : step} color={turn < 0 ? undefined : colorOf(trail, turn)} turn={turn} scale={scale} style={{ left: `${x}%`, top: `${y}%` }} />
                {bet !== undefined && <Bet bb={bet} turn={turn} style={{ left: `${betX}%`, top: `${betY}%` }} />}
              </div>
            );
          })}
          {own !== undefined && <Bet bb={own} turn={-1} style={{ left: '50%', top: '51%' }} />}
          <div className="r-hero">
            {cards.map((card, i) => (
              <PlayingCard key={card} card={card} width={cardWidth(scale, height)} decorative style={{ rotate: `${i === 0 ? -5 : 5}deg` }} className="r-hero-card" />
            ))}
            <span className="r-plate r-hero-plate">
              <b>{SEAT_NAMES[seats[hero]].short}</b>
            </span>
          </div>
        </div>
      )}
    </div>
  );
});

const colorOf = (trail: Deal['trail'], turn: number): string | undefined => {
  const { actions } = trail[turn];
  return lookOf(trail[turn]).actions[actions.findIndex(({ token }) => token === lastOf(trail).line[turn])]?.color;
};

const DID: Readonly<Record<Step['kind'], string>> = { fold: 'Fold', check: 'Check', call: 'Call', bet: 'Raise', raise: 'Raise' };

interface ChairProps {
  readonly seat: string;
  /** What the player did last. Without it they have not acted yet. */
  readonly step: Step | undefined;
  readonly color: string | undefined;
  /** The place of that action in the hand, -1 without one. */
  readonly turn: number;
  readonly scale: number;
  readonly style: CSSProperties;
}

function Chair({ seat, step, color, turn, scale, style }: ChairProps) {
  const isOut = step?.kind === 'fold';
  const isAllIn = step?.kind === 'raise' && step.allIn;
  return (
    <div className="r-chair" data-out={isOut || undefined} data-turn={turn} style={style}>
      {!isOut && (
        <span className="r-backs">
          <PlayingCard card={null} width={BACK_WIDTH * scale} decorative />
          <PlayingCard card={null} width={BACK_WIDTH * scale} decorative />
        </span>
      )}
      <span className="r-plate">
        <b>{seat}</b>
        {step && (
          <small data-all-in={isAllIn || undefined} style={{ '--c': color } as CSSProperties}>
            {isAllIn ? 'All-in' : DID[step.kind]}
          </small>
        )}
      </span>
    </div>
  );
}

const Bet = ({ bb, turn, style }: { readonly bb: number; readonly turn: number; readonly style: CSSProperties }) => (
  <span className="r-bet" data-turn={turn} style={style}>
    <Chip bb={bb} />
    {size(bb)}
  </span>
);

/** Seen from above, in the colours that chips of this value have at the table. */
const Chip = ({ bb }: { readonly bb: number }) => (
  <svg className="r-chip" viewBox="0 0 20 20" data-worth={bb >= 25 ? 'much' : bb >= 5 ? 'more' : bb >= 1 ? 'some' : 'little'}>
    <circle cx="10" cy="10" r="9.3" />
    <circle className="r-chip-rim" cx="10" cy="10" r="7.2" />
    <circle className="r-chip-ring" cx="10" cy="10" r="4.3" />
  </svg>
);

/** ms between two players, and until the first one acts: the cards come first. */
const TURN_MS = 45;
const LEAD_MS = 120;

/** Everything arrives in the order in which it happened, so the hand tells itself. Returns the function that stops it. */
function dealIn(scene: HTMLElement): () => void {
  const animations: Animation[] = [];
  const play = (el: Element, frames: Keyframe[], duration: number, delay = 0) => {
    animations.push(el.animate(frames, { duration, delay, easing: EASE.move, fill: 'backwards' }));
  };
  if (prefersStill()) {
    // The table itself stays, so that nothing flashes.
    scene.querySelectorAll('.r-pot, .r-chair, .r-bet, .r-hero').forEach((el) => play(el, [{ opacity: 0 }, {}], FADE_MS));
  } else {
    scene.querySelectorAll('.r-hero-card').forEach((card, i) => {
      play(card, [{ opacity: 0, transform: 'translateY(-70%) scale(.72)' }, { opacity: 1, offset: 0.4 }, { transform: 'none' }], 280, i * 60);
    });
    scene.querySelectorAll<HTMLElement>('[data-turn]').forEach((el) => {
      const turn = Number(el.dataset.turn);
      if (turn < 0) return;
      const delay = LEAD_MS + turn * TURN_MS;
      if (el.matches('.r-bet')) play(el, [{ opacity: 0, transform: 'scale(.6)' }, {}], 200, delay);
      el.querySelectorAll('[data-out] b').forEach((name) => play(name, [{ opacity: 1 }, {}], 200, delay));
      el.querySelectorAll('small').forEach((word) => play(word, [{ opacity: 0 }, {}], 160, delay));
    });
  }
  return () => animations.forEach((animation) => animation.cancel());
}
