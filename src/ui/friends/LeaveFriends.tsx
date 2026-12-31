import type { Company } from '@/game/types';
import { Button, Sheet } from '@/ui/kit';
import { hostOf, meIn } from './words';

interface LeaveFriendsProps {
  readonly open: boolean;
  readonly company: Company;
  readonly onClose: () => void;
  readonly onLeave: () => void;
}

/** Asks once before the player gets up. For whoever deals it is the end of the table. */
export function LeaveFriends({ open, company, onClose, onLeave }: LeaveFriendsProps) {
  const isHost = meIn(company)?.isHost ?? false;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={isHost ? 'End the table?' : 'Leave the table?'}
      detents={['fit']}
      footer={
        <>
          <Button onClick={onClose}>Stay</Button>
          <Button variant="danger" onClick={onLeave}>
            {isHost ? 'End it' : 'Leave'}
          </Button>
        </>
      }
    >
      <p className="t-body t-2">{isHost ? 'You have opened this table, so it ends for everybody.' : `${hostOf(company)?.name ?? 'The others'} and the others play on, and your chips are gone. With the code you can come back for new ones.`}</p>
    </Sheet>
  );
}
