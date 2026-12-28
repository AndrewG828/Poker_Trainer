import type { Grade } from '@/coach/types';
import { StrategyBar } from '@/ui/charts';
import { GradeBadge } from '@/ui/kit';
import { Numbers } from '../HandCard';
import { lastOf } from '../line';
import { lookOf } from '../look';
import { reasonFor } from '../reason';
import type { Deal } from './deal';
import type { Answer } from './drill';
import type { Mark } from './grade';
import { verdictText } from './words';

/** The same signs as in the reviews of the coach. */
const GRADES: Readonly<Record<Mark, Grade>> = { right: 'best', fine: 'good', wrong: 'mistake' };

interface VerdictProps {
  readonly deal: Deal;
  readonly answer: Answer;
  /** Room for a table with the worth of every action. */
  readonly isRoomy: boolean;
}

/** What the answer was worth, what balanced play does, and why. */
export function Verdict({ deal, answer, isRoomy }: VerdictProps) {
  const { trail, hand, again } = deal;
  const { choice, best, mark } = answer;
  const node = lastOf(trail);
  const { range } = lookOf(node);
  return (
    <div className="r-verdict">
      <GradeBadge grade={GRADES[mark]} size="lg">
        {verdictText(answer, again)}
      </GradeBadge>
      <StrategyBar mix={range.actions.map((action, i) => ({ ...action, share: range.freq[i][hand] }))} chosen={range.source.indexOf(choice)} legend={!isRoomy} />
      {isRoomy && <Numbers node={node} hand={hand} />}
      <p>{reasonFor(trail, hand, best, choice === best ? undefined : choice, mark === 'fine')}</p>
    </div>
  );
}
