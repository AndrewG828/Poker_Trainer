import { buyInOf } from '@/game/table';
import { formatMoney } from '@/poker/format';
import type { Cents } from '@/poker/types';
import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import type { TableSetup } from '@/store/types';
import { ControlRow, Menu, Row, Section, Segmented, ToggleRow } from '@/ui/kit';
import type { MenuItem } from '@/ui/kit';
import { bestFit, buyInsIn, comfort, DEPTHS, ENOUGH, mixesFor, STAKES, stakesName } from './setup';

const DEPTH_OPTIONS = DEPTHS.map((depth) => ({ value: depth, label: `${depth} bb`, ariaLabel: `${depth} big blinds` }));

const DEPTH_WORDS: Readonly<Record<number, string>> = {
  50: 'Short stacks: the big decisions come early.',
  100: 'The usual depth. Most advice is written for it.',
  200: 'Deep stacks: bigger pots and harder rivers.',
};

const buyIns = (count: number): string => `${count} ${count === 1 ? 'buy-in' : 'buy-ins'}`;

/** Said kindly: it is play money, and there is always more. */
function advice(money: Cents, cost: Cents): string {
  const count = buyInsIn(money, cost);
  if (count === 0) return `You need ${formatMoney(cost)} for this one.`;
  if (count >= ENOUGH) return `You have ${buyIns(count)}. That is plenty.`;
  if (count === 1) return `One buy-in is all you have. ${ENOUGH} or more survive a bad run.`;
  return `You have ${buyIns(count)}. ${ENOUGH} or more survive a bad run.`;
}

interface SetupListProps {
  readonly setup: TableSetup;
  /** What the player can sit down with. */
  readonly money: Cents;
  readonly onChange: (changes: Partial<TableSetup>) => void;
}

/** Everything about a new table but the number of players. */
export function SetupList({ setup, money, onChange }: SetupListProps) {
  const { bb, depth, opponents, freshStacks } = setup;
  const offered = mixesFor(useStore(settings, ({ exploit }) => exploit));
  const mix = offered.find(({ value }) => value === opponents) ?? offered[0];
  const cost = buyInOf(setup);
  const best = bestFit(money, depth);

  const mixes = offered.map(({ value, label, text, goal }): MenuItem => ({
    label,
    detail: `${text} ${goal}`,
    checked: value === opponents,
    onSelect: () => onChange({ opponents: value }),
  }));
  const stakes = STAKES.map((option): MenuItem => {
    const price = option * depth;
    const count = buyInsIn(money, price);
    const note = { fine: buyIns(count), risky: `${buyIns(count)}, risky`, 'too-much': `Costs ${formatMoney(price)}` }[comfort(money, price)];
    return {
      label: stakesName(option),
      detail: option === best ? `${note}, a good fit` : note,
      checked: option === bb,
      disabled: price > money,
      onSelect: () => onChange({ bb: option }),
    };
  });

  return (
    <Section className="l-list">
      <Menu label="Opponents" width={320} align="end" items={mixes} trigger={<Row title="Opponents" value={mix.label} subtitle={mix.text} chevron="menu" />} />
      <Menu label="Stakes" width={250} align="end" items={stakes} trigger={<Row title="Stakes" value={stakesName(bb)} subtitle={advice(money, cost)} chevron="menu" />} />
      <ControlRow label="Buy-in" value={formatMoney(cost)} hint={DEPTH_WORDS[depth]} className="l-buyin">
        <Segmented label="Buy-in" options={DEPTH_OPTIONS} value={depth} onChange={(next) => onChange({ depth: next })} />
      </ControlRow>
      <ToggleRow
        title="Fresh stacks each hand"
        subtitle={freshStacks ? 'Everybody starts with a full buy-in.' : 'What you win or lose stays on the table.'}
        checked={freshStacks}
        onChange={(next) => onChange({ freshStacks: next })}
      />
    </Section>
  );
}
