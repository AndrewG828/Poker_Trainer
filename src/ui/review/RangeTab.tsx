import { useMemo, useState } from 'react';
import type { DecisionFacts, VillainFacts } from '@/brain/types';
import type { ReviewedDecision } from '@/coach/types';
import { count } from '@/coach/words';
import { classOf } from '@/poker/cards';
import { formatPercent } from '@/poker/format';
import type { AmountUnits } from '@/poker/format';
import type { Street } from '@/poker/types';
import { BarList, RangeGrid, RangeLegend } from '@/ui/charts';
import type { ChartAction } from '@/ui/charts';
import { Pill, prefersStill, Section, Segmented } from '@/ui/kit';
import { playsOf } from './plays';
import { className } from './words';

interface RangeTabProps {
  readonly decision: ReviewedDecision;
  readonly units: AmountUnits;
}

/** Whose hands are shown: the player's own or those of the opponent in this seat. */
type Whose = 'you' | number;

/** From this many opponents on, names no longer fit side by side. */
const CROWD = 4;

/** All hands somebody can hold at this moment, and what balanced play does with them. */
export function RangeTab({ decision, units }: RangeTabProps) {
  const { facts } = decision;
  // First in, nobody behind has done anything yet, and a grid of all hands says nothing.
  const villains = facts.spot === 'open' ? [] : facts.villains;
  const [whose, setWhose] = useState<Whose>('you');
  const villain = villains.find((v) => v.seat === whose);
  const options: { readonly value: Whose; readonly label: string }[] = [{ value: 'you', label: 'You' }, ...villains.map((v) => ({ value: v.seat, label: v.name }))];
  return (
    <div className="rv-tab">
      {options.length > CROWD ? (
        <div className="rv-people" role="group" aria-label="Whose hands" data-own-drag="">
          {options.map(({ value, label }) => (
            <Pill
              key={value}
              selected={value === (villain?.seat ?? 'you')}
              onClick={(e) => {
                setWhose(value);
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: prefersStill() ? 'instant' : 'smooth' });
              }}
            >
              {label}
            </Pill>
          ))}
        </div>
      ) : (
        options.length > 1 && <Segmented size="sm" label="Whose hands" options={options} value={villain?.seat ?? 'you'} onChange={setWhose} />
      )}
      {villain ? <Theirs villain={villain} street={facts.street} /> : <Yours decision={decision} units={units} isFirstIn={facts.spot === 'open'} />}
    </div>
  );
}

function Yours({ decision, units, isFirstIn }: RangeTabProps & { readonly isFirstIn: boolean }) {
  const { facts } = decision;
  const plays = useMemo(() => playsOf(decision, units), [decision, units]);
  const actions = useMemo(() => plays.map(({ label, color, quiet }): ChartAction => ({ label, color, quiet })), [plays]);
  const freq = useMemo(() => plays.map((p) => facts.strategyGrid[p.index] ?? []), [plays, facts]);
  const they = facts.villains.length === 1 ? facts.villains[0].name : 'They';
  return (
    <div className="rv-columns">
      <div className="rv-column">
        <Section title="Your hands here, and how to play them" padded footer="The fuller a cell, the more often you still have that hand here. The colours show what balanced play does with it. Your own hand has the ring.">
          <div className="rv-grid">
            <RangeGrid label="Your range" actions={actions} reach={filled(facts.rangeGrid)} freq={freq} hero={classOf(...facts.hole)} />
            <RangeLegend actions={actions} shares={plays.map((p) => p.rangeShare)} />
          </div>
        </Section>
      </div>
      <div className="rv-column">
        <Section title="Range against range" padded footer={isFirstIn ? `Nobody has shown anything yet: ${whoIsLeft(facts)} can still have any two cards.` : undefined}>
          <BarList
            targetWord={they}
            items={[
              { key: 'all', label: 'Wins on average', you: facts.rangeEquity, target: isFirstIn ? null : 1 - facts.rangeEquity },
              ...(isFirstIn ? [] : [{ key: 'top', label: 'Very strong hands', you: facts.nuts.hero, target: facts.nuts.villain }]),
            ]}
          />
        </Section>
      </div>
    </div>
  );
}

const whoIsLeft = ({ opponents }: DecisionFacts): string => (opponents === 1 ? 'the player behind you' : `the ${count(opponents)} players behind you`);

/** Late in a hand little is left of any range. Then the most likely hand fills its cell, and the others compare with it. */
function filled(reach: readonly number[]): readonly number[] {
  const top = Math.max(...reach);
  return top > 0 && top < 1 ? reach.map((share) => share / top) : reach;
}

const THEIR_ACTIONS: readonly ChartAction[] = [{ label: 'In the range', color: '#7FA3C4' }];
const ALL_OF_IT: readonly (readonly number[])[] = [Array<number>(169).fill(1)];

/** Rarer classes would only print "<1%". */
const WORTH_A_LINE = 0.005;

function Theirs({ villain, street }: { readonly villain: VillainFacts; readonly street: Street }) {
  const { name, grid, width, beaten, classes } = villain;
  const reach = useMemo(() => filled(grid), [grid]);
  const chance = <b>{formatPercent(beaten)}</b>;
  return (
    <div className="rv-columns">
      <div className="rv-column">
        <Section title={`What ${name} can have here`} padded footer={`${formatPercent(width)} of all starting hands, as balanced play would hold them. The fuller a cell, the more likely the hand.`}>
          <RangeGrid label={`Range of ${name}`} actions={THEIR_ACTIONS} reach={reach} freq={ALL_OF_IT} />
        </Section>
      </div>
      <div className="rv-column">
        <Section title="Against your hand" padded>
          <div className="rv-against">
            <p className="rv-text">{street === 0 ? <>You win {chance} of the time against these hands.</> : <>You are ahead of {chance} of these hands right now.</>}</p>
            {classes.length > 0 && (
              <BarList
                items={classes
                  .filter((c) => c.share >= WORTH_A_LINE)
                  .map((c) => ({ key: c.key, label: className(c.key, street), you: c.share, verdict: <span className="rv-beaten">you beat {formatPercent(c.beaten)}</span> }))}
              />
            )}
          </div>
        </Section>
      </div>
    </div>
  );
}
