import { isFreeLeak } from '@/coach/leaks';
import type { Leak } from '@/coach/types';
import { leakDecision } from '@/ui/hands/leakHands';
import { counted } from '@/ui/hands/listing';
import { ChevronRightIcon, HintIcon, routeHref, Section } from '@/ui/kit';
import { MANY_HANDS } from './play';
import { inBb } from './sentences';
import type { Study } from './study';

/** The habits that cost the most, each with what to do about it and the hands that show it. */
export function LeakSection({ study }: { readonly study: Study }) {
  const { reviewed, report } = study;
  return (
    <Section title="Leaks" card={false}>
      {report.leaks.length > 0 ? (
        <ul className="pg-leaks">
          {report.leaks.map((leak) => (
            <LeakCard key={leak.id} leak={leak} study={study} />
          ))}
        </ul>
      ) : (
        <div className="pg-card k-surface">
          <h3 className="pg-say">{reviewed.length < MANY_HANDS ? 'Too few hands to see a habit' : 'No habit costs you much'}</h3>
          <p className="pg-text">
            {reviewed.length < MANY_HANDS
              ? `A leak is a mistake that keeps coming back. It takes about ${MANY_HANDS} hands before one can show.`
              : 'A leak is a mistake that keeps coming back. In these hands there is none that stands out from the rest.'}
          </p>
        </div>
      )}
    </Section>
  );
}

function LeakCard({ leak, study: { hands, range } }: { readonly leak: Leak; readonly study: Study }) {
  const shown = hands.filter((hand) => leakDecision(leak.id, hand) >= 0).length;
  return (
    <li className="pg-card k-surface pg-leak">
      <h3 className="pg-say">{leak.title}</h3>
      <p className="pg-cost">{isFreeLeak(leak.id) ? 'Costs little so far' : `Costs about ${inBb(leak.cost)} per 100 hands`}</p>
      <p className="pg-text">{leak.detail}</p>
      <p className="pg-tip">
        <HintIcon size={20} />
        <span>{leak.tip}</span>
      </p>
      {shown > 0 && (
        <a className="pg-more" href={routeHref({ screen: 'hands', query: { leak: leak.id, ...(range !== 'all' && { last: range }) } })}>
          <span>See {counted(shown)}</span>
          <ChevronRightIcon size={16} />
        </a>
      )}
    </li>
  );
}
