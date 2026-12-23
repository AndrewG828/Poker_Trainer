import type { DecisionFacts } from '@/brain/types';
import { chosenOption, optionClass } from '@/coach/facts';
import type { PriceBar as Price, ReviewedDecision } from '@/coach/types';
import { formatPercent } from '@/poker/format';
import { PriceBar } from '@/ui/charts';
import { STREET_NAMES } from './words';

/**
 * First in, everybody behind counts as an opponent, although most of them will fold. The chance against all of them
 * says little then. Against a single one it says as much as anywhere else.
 */
export const isChanceKnown = ({ spot, opponents }: DecisionFacts): boolean => spot !== 'open' || opponents === 1;

/** The price, if it can be shown. Without a known chance there is nothing to compare the price of a call with. */
export const shownPrice = ({ facts, price }: ReviewedDecision): Price | null =>
  price?.kind === 'call' && !isChanceKnown(facts) ? null : price;

/** What the hand had and what the play needed. A bet is measured by its folds, so the win chance stands beside them. */
export function Chances({ decision }: { readonly decision: ReviewedDecision }) {
  const { facts } = decision;
  const price = shownPrice(decision);
  const isBeside = price?.kind !== 'call' && isChanceKnown(facts);
  if (!price && !isBeside) return null;
  return (
    <div className="rv-chances" data-kind={price?.kind}>
      {price && <PriceBar price={price} />}
      {isBeside && (
        <p className="rv-win">
          Win <span>chance</span> <b>{formatPercent(facts.equity)}</b>
        </p>
      )}
    </div>
  );
}

/** From this difference on, what a hand is worth after later bets decides, and the bare win chance would mislead. */
const TELLING = 0.05;

/** The same in one line, for a hand that needs no more: "River call: needed 38%, had 39%". */
export function ChancesLine({ decision }: { readonly decision: ReviewedDecision }) {
  const { facts } = decision;
  const price = shownPrice(decision);
  const mine = chosenOption(facts);
  if (!price || !mine) return null;
  const isMeasuredByFolds = price.kind === 'bet' && optionClass(mine) === 'aggressive' && price.foldsNeeded > 0;
  if (!isMeasuredByFolds && !isChanceKnown(facts)) return null;
  return (
    <p className="rv-win">
      {STREET_NAMES[facts.street]} {mine.allIn ? 'all-in' : mine.action.kind}:{' '}
      {price.kind === 'call' ? (
        <>
          needed <b>{formatPercent(price.needed)}</b>, had <b>{formatPercent(price.had)}</b>
          {price.playsLike !== null && Math.abs(price.playsLike - price.had) >= TELLING && (
            <>
              , plays like <b>{formatPercent(price.playsLike)}</b>
            </>
          )}
        </>
      ) : isMeasuredByFolds ? (
        <>
          they fold <b>{formatPercent(price.folds)}</b>, must fold <b>{formatPercent(price.foldsNeeded)}</b>
        </>
      ) : (
        <>
          win chance <b>{formatPercent(facts.equity)}</b>
        </>
      )}
    </p>
  );
}
