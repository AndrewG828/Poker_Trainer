import { useLayoutEffect, useRef } from 'react';
import type { HandReview } from '@/coach/types';
import type { AmountUnits } from '@/poker/format';
import { HERO } from '@/poker/rules';
import type { Card, HandConfig, Street } from '@/poker/types';
import { CardRow } from '@/ui/cards';
import { prefersStill } from '@/ui/kit';
import { Dot, onDotKeys } from './Dot';
import { STREET_NAMES } from './words';

interface TimelineProps {
  readonly review: HandReview;
  readonly config: HandConfig;
  readonly at: number;
  readonly units: AmountUnits;
  readonly onAt: (decision: number) => void;
}

/** The cards that came with a street. Before the flop these are the player's own. */
function cardsOf({ seats, runout }: HandConfig, street: Street): readonly Card[] {
  return street === 0 ? seats[HERO].hole : street === 1 ? runout.slice(0, 3) : [runout[street + 1]];
}

/** The hand from left to right: the streets with their cards, and under them one graded dot per decision. */
export function Timeline({ review: { decisions, luck }, config, at, units, onAt }: TimelineProps) {
  const strip = useRef<HTMLDivElement>(null);
  const isPlaced = useRef(false);
  // Streets the player saw. What was dealt after a fold stays out of it.
  const last = Math.max(...decisions.map((d) => d.facts.street), ...luck.map((p) => p.street));
  const streets = ([0, 1, 2, 3] as const).filter((street) => street <= last);
  const current = decisions[at].facts.street;

  // Moves the strip alone: scrollIntoView would move the sheet and the page too.
  useLayoutEffect(() => {
    const el = strip.current;
    const dot = el?.querySelectorAll<HTMLElement>('[role=radio]')[at];
    if (!el || !dot) return;
    const show = (behavior: ScrollBehavior) => {
      const left = dot.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft;
      el.scrollTo({ left: left + dot.offsetWidth / 2 - el.clientWidth / 2, behavior });
    };
    show(!isPlaced.current || prefersStill() ? 'instant' : 'smooth');
    isPlaced.current = true;
    // On a turned phone another part of the strip is in sight.
    let width = el.clientWidth;
    const watcher = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      show('instant');
    });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [at]);

  return (
    <div ref={strip} className="rv-time" role="radiogroup" aria-label="Decisions" onKeyDown={(e) => onDotKeys(e, at, decisions.length, onAt)}>
      {streets.map((street) => (
        <div key={street} className="rv-time-street" data-current={street === current || undefined} data-later={street > current || undefined}>
          <span className="rv-time-name">{STREET_NAMES[street]}</span>
          <CardRow className="rv-time-cards" cards={cardsOf(config, street)} width={30} gap={3} label={street === 0 ? 'Your cards' : STREET_NAMES[street]} />
          <span className="rv-time-dots">
            {decisions.map(
              (decision, i) =>
                decision.facts.street === street && <Dot key={i} decision={decision} units={units} open={i === at} tabStop={i === at} onOpen={() => onAt(i)} />,
            )}
          </span>
        </div>
      ))}
    </div>
  );
}
