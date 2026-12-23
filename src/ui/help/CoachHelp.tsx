import type { Grade, PriceBar as Price } from '@/coach/types';
import { ACTION_COLORS, PriceBar, StrategyBar } from '@/ui/charts';
import { GradeBadge, Section } from '@/ui/kit';

const PRICE: Price = { kind: 'call', needed: 0.25, had: 0.34, playsLike: 0.34 };

const PLAYS = [
  { name: 'Call', value: '+1.4 bb', isBest: true },
  { name: 'Raise', value: '+0.6 bb', isBest: false },
  { name: 'Fold', value: '0 bb', isBest: false },
];

const GRADES: readonly { readonly grade: Grade; readonly text: string }[] = [
  { grade: 'best', text: 'What balanced play usually does here.' },
  { grade: 'good', text: 'Less usual, and it costs nothing.' },
  { grade: 'inaccuracy', text: 'Costs a little. Good to know, no reason to worry.' },
  { grade: 'mistake', text: 'Costs real money when it becomes a habit.' },
  { grade: 'blunder', text: 'Costs a lot. Look at this one first.' },
];

const MIX = [
  { label: 'Raise', color: ACTION_COLORS.betM, share: 0.25 },
  { label: 'Call', color: ACTION_COLORS.check, share: 0.6 },
  { label: 'Fold', color: ACTION_COLORS.fold, share: 0.15 },
];

/** What the numbers of a review mean, shown with the real parts of a review. */
export function CoachHelp() {
  return (
    <>
      <Section title="Win chance and price" padded>
        <PriceBar price={PRICE} />
        <p className="h-text">
          “You had” is how often your hand wins against everything the others can hold there. “Needed” is the price of the call. With clearly more than you needed a call is right, whatever the last card was. While more bets can follow, some hands are worth less than that. Then it says what yours plays like.
        </p>
      </Section>
      <Section title="EV: what a play is worth" padded>
        <dl className="h-plays">
          {PLAYS.map(({ name, value, isBest }) => (
            <div key={name} data-best={isBest || undefined}>
              <dt>{name}</dt>
              <dd className="num">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="h-text">
          This is what each play wins on average, if you could repeat it many times. Your play is compared with the best one: whoever folds here gives away about 1.4 big blinds.
        </p>
      </Section>
      <Section title="Grades" padded footer="Where one grade ends and the next begins depends on the pot and on your level in Settings.">
        <dl className="h-grades">
          {GRADES.map(({ grade, text }) => (
            <div key={grade}>
              <dt>
                <GradeBadge grade={grade} />
              </dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title="More than one right answer" padded>
        <StrategyBar mix={MIX} />
        <p className="h-text">Balanced play does not always do the same with the same hand. The bar shows how often it does what. If two plays are worth the same, neither is a mistake.</p>
      </Section>
      <Section title="Luck is counted apart" padded>
        <p className="h-text">You can play well and lose. The coach grades the decision, and shows under Luck how your chances moved from street to street.</p>
      </Section>
    </>
  );
}
