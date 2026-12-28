import { BarList } from '@/ui/charts';
import { listed } from '@/coach/words';
import { SEAT_NAMES } from '@/poker/seatNames';
import { counted } from '@/ui/hands/listing';
import { STREET_NAMES } from '@/ui/hands/reading';
import { Section } from '@/ui/kit';
import { ENOUGH_DECISIONS, ENOUGH_HANDS } from './play';
import { inBbColumn, seatWords, streetWords } from './sentences';
import { costlyStreets, seatCosts, streetCosts } from './spots';
import type { Study } from './study';

const longest = (costs: readonly { readonly per100: number }[]): number => Math.max(0.1, ...costs.map(({ per100 }) => per100));

/** Where it goes wrong: on which street and in which seat. Everything is given up per 100 hands, like the number at the top. */
export function SpotSection({ study: { report } }: { readonly study: Study }) {
  if (report.hands < ENOUGH_HANDS || report.decisions < ENOUGH_DECISIONS) return null;
  const streets = streetCosts(report);
  const seats = seatCosts(report);
  return (
    <Section title="Where you give it up" card={false}>
      <div className="pg-cards">
        <div className="pg-card k-surface">
          <h3 className="pg-say">{streetWords(costlyStreets(streets))}</h3>
          <BarList items={streets.map(({ street, per100 }) => ({ key: String(street), label: STREET_NAMES[street], you: per100 }))} max={longest(streets)} format={inBbColumn} />
          <p className="pg-foot">Per 100 hands. The four streets add up to the number at the top.</p>
        </div>
        {seats.known.length > 0 ? (
          <div className="pg-card k-surface">
            <h3 className="pg-say">{seatWords(seats.known)}</h3>
            <BarList items={seats.known.map(({ position, hands, per100 }) => ({ key: position, label: <SeatLabel name={SEAT_NAMES[position].title} hands={hands} />, you: per100 }))} max={longest(seats.known)} format={inBbColumn} />
            <p className="pg-foot">
              Per 100 hands in that seat.
              {seats.unknown.length > 0 && ` Fewer than ${ENOUGH_HANDS} hands so far: ${listed(seats.unknown.map((position) => SEAT_NAMES[position].long))}.`}
            </p>
          </div>
        ) : (
          <div className="pg-card pg-empty k-surface">
            <h3 className="pg-say">Too few hands in each seat</h3>
            <p className="pg-text">From {ENOUGH_HANDS} hands in a seat on, you will see here what you give up there.</p>
          </div>
        )}
      </div>
    </Section>
  );
}

const SeatLabel = ({ name, hands }: { readonly name: string; readonly hands: number }) => (
  <>
    {name} <span className="pg-aside">{counted(hands)}</span>
  </>
);
