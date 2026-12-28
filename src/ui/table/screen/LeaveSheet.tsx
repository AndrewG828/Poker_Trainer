import { formatAmountWithUnit, formatMoney, type AmountUnits } from '@/poker/format';
import { HERO } from '@/poker/rules';
import type { HandState } from '@/poker/types';
import { Button, Sheet } from '@/ui/kit';

interface LeaveSheetProps {
  readonly open: boolean;
  readonly hand: HandState;
  readonly units: AmountUnits;
  readonly onClose: () => void;
  readonly onLeave: () => void;
}

/** Asks once before a running hand is given up. */
export function LeaveSheet({ open, hand, units, onClose, onLeave }: LeaveSheetProps) {
  const { total, stack } = hand.players[HERO];
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Leave during a hand?"
      detents={['fit']}
      footer={
        <>
          <Button onClick={onClose}>Keep playing</Button>
          <Button variant="danger" onClick={onLeave}>
            Fold and leave
          </Button>
        </>
      }
    >
      <p className="t-body t-2">
        Your cards are folded{total > 0 && `, and the pot keeps the ${formatAmountWithUnit(total, units)} you have put in`}. You take {formatMoney(stack)} with you.
      </p>
    </Sheet>
  );
}
