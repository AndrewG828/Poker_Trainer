import { ENOUGH } from '@/coach/tally';
import type { StatLine } from '@/coach/types';
import { BarList } from '@/ui/charts';
import type { BarItem } from '@/ui/charts';
import { Badge, Section, Term } from '@/ui/kit';
import { statWords } from './sentences';
import type { Study } from './study';

const isKnown = ({ chances }: StatLine): boolean => chances >= ENOUGH;

const item = ({ key, label, help, you, target, signal }: StatLine): BarItem => ({
  key,
  label: <Term title={label} text={help} />,
  you,
  target,
  verdict: signal === 'too-high' ? <Badge tone="warn">Too high</Badge> : signal === 'too-low' ? <Badge tone="warn">Too low</Badge> : undefined,
});

/** In the first hands nothing has come up often enough. */
export const canCompare = ({ report }: Study): boolean => report.stats.some(isKnown);

/** The habits in numbers. The comparison is with what balanced play does with the very same cards, so good or bad cards do not matter. */
export function StatSection({ study: { report } }: { readonly study: Study }) {
  const known = report.stats.filter(isKnown);
  const unknown = report.stats.filter((line) => !isKnown(line));
  return (
    <Section title="Against balanced play" card={false}>
      <div className="pg-card k-surface">
        <h3 className="pg-say">{statWords(known)}</h3>
        <BarList items={known.map(item)} className="pg-stats" />
        {unknown.length > 0 && <p className="pg-foot">Too few chances so far: {unknown.map(({ label, chances }) => `${label.toLowerCase().replaceAll('-', '\u2011')} (${chances})`).join(', ')}.</p>}
      </div>
    </Section>
  );
}
