import { RangeGrid, StrategyBar } from '@/ui/charts';
import { Button, routeHref, Sheet } from '@/ui/kit';
import { placeQuery } from '../address';
import { lastOf, stepsOf } from '../line';
import { lookOf } from '../look';
import { situation } from '../words';
import type { Deal } from './deal';

interface RangeSheetProps {
  readonly deal: Deal;
  readonly open: boolean;
  readonly onClose: () => void;
}

/** What balanced play does with every other hand in the same spot. The hand that was asked for is ringed. */
export function RangeSheet({ deal, open, onClose }: RangeSheetProps) {
  const { trail, hand } = deal;
  const node = lastOf(trail);
  const { range } = lookOf(node);
  const [past, seat] = situation(stepsOf(trail), node.position ?? 'BB');
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="The whole range"
      wide="side"
      detents={['fit']}
      footer={
        <Button block href={routeHref({ screen: 'ranges', query: placeQuery({ ...deal, hand }) })}>
          Open in the charts
        </Button>
      }
    >
      <div className="r-sheet">
        <p className="r-sheet-said">{`${past}, ${seat}.`}</p>
        <RangeGrid actions={range.actions} reach={range.reach} freq={range.freq} label="What to do with every hand" hero={hand} />
        <StrategyBar mix={range.actions.map((action, i) => ({ ...action, share: range.shares[i] }))} />
      </div>
    </Sheet>
  );
}
