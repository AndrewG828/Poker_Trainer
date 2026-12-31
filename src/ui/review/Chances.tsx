import type { DecisionFacts } from '@/brain/types';
import { chosenOption, optionClass } from '@/coach/facts';
import { chanceText } from '@/coach/price';
import type { PriceBar as Price, ReviewedDecision } from '@/coach/types';
import { percentSpan } from '@/coach/words';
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

/** From this difference on, what a hand is worth after later bets decides, and the bare win chance would mislead. */
const TELLING = 0.05;

/** What later bets make of the win chance. Null where it is about the same. */
const tellingLikes = (price: Price | null): number | null =>
  price?.kind === 'call' && price.playsLike !== null && Math.abs(price.playsLike - price.had) >= TELLING ? price.playsLike : null;

const isPaidFor = (price: Price | null): boolean => price?.kind === 'call' && price.had >= price.needed;

/** What the hand had and what the play needed. A bet is measured by its folds, so the win chance stands beside them. */
export function Chances({ decision }: { readonly decision: ReviewedDecision }) {
  const { facts } = decision;
  const price = shownPrice(decision);
  const likes = tellingLikes(price);
  const isBeside = price?.kind !== 'call' && isChanceKnown(facts);
  if (!price && !isBeside) return null;
  return (
    <div className="rv-chances" data-kind={price?.kind}>
      {price && <PriceBar price={price} />}
      {/* On the card this takes the place of the bar's own note, which needs a line for itself. */}
      {likes !== null && (
        <p className="rv-likes" data-enough={isPaidFor(price)}>
          <i className="ch-price-ghost-key" aria-hidden="true" />
          Plays like <b>{formatPercent(likes)}</b>
        </p>
      )}
      {isBeside && (
        <p className="rv-win">
          Win <span>chance</span> <b>{chanceText(facts)}</b>
        </p>
      )}
    </div>
  );
}

interface ChancesLineProps {
  readonly decision: ReviewedDecision;
  /** The text above it has named the chances. */
  readonly isTold: boolean;
}

/** The same in one line, for a hand that needs no more: "River call: needed 38%, had 39%", or only the street where there is nothing to add. */
export function ChancesLine({ decision, isTold }: ChancesLineProps) {
  const { facts } = decision;
  const price = shownPrice(decision);
  const likes = tellingLikes(price);
  const mine = chosenOption(facts);
  const isMeasuredByFolds = price?.kind === 'bet' && mine !== undefined && optionClass(mine) === 'aggressive' && price.foldsNeeded > 0;
  if (isTold || !price || !mine || (!isMeasuredByFolds && !isChanceKnown(facts))) return <p className="rv-win">{STREET_NAMES[facts.street]}</p>;
  return (
    <p className="rv-win">
      {STREET_NAMES[facts.street]} {mine.allIn ? 'all-in' : mine.action.kind}:{' '}
      {price.kind === 'call' ? (
        <>
          needed <b>{formatPercent(price.needed)}</b>, had <b>{price.span ? percentSpan(price.span) : formatPercent(price.had)}</b>
          {likes !== null && (
            <>
              , plays like <b>{formatPercent(likes)}</b>
            </>
          )}
        </>
      ) : isMeasuredByFolds ? (
        <>
          they fold <b>{formatPercent(price.folds)}</b>, must fold <b>{formatPercent(price.foldsNeeded)}</b>
        </>
      ) : (
        <>
          win chance <b>{chanceText(facts)}</b>
        </>
      )}
    </p>
  );
}
