import type { Company, Friend } from '@/game/types';
import { formatAmount, formatAmountWithUnit, type AmountUnits } from '@/poker/format';
import { useStore } from '@/store/createStore';
import { Section, Sheet } from '@/ui/kit';
import { Invite } from './Invite';
import { friends } from './live';
import { People } from './People';
import { meIn } from './words';

interface PeopleSheetProps {
  readonly open: boolean;
  readonly company: Company;
  readonly units: AmountUnits;
  readonly onClose: () => void;
}

/** Everybody at the table with their chips, and the way for more to come. */
export function PeopleSheet({ open, company, units, onClose }: PeopleSheetProps) {
  const invitation = useStore(friends, (now) => now.invitation);
  const people = company.people.toSorted((a, b) => Number(a.isBot) - Number(b.isBot));
  const figures = ({ chips, net, place }: Friend) =>
    place === 'waiting' || (chips === 0 && net === 0) ? null : (
      <span className="fr-figures num">
        <span>{formatAmountWithUnit(chips, units)}</span>
        <span data-up={net > 0 || undefined}>
          <span className="sr-only">{net < 0 ? 'lost so far' : 'won so far'} </span>
          {formatAmount(net, units, { sign: true })}
        </span>
      </span>
    );
  return (
    <Sheet open={open} onClose={onClose} title="At the table" detents={['fit']} className="fr-sheet">
      <Section footer="Chips before this hand, and below them what everybody has won or lost so far.">
        <People people={people} figures={figures} onRemove={meIn(company)?.isHost ? friends.remove : undefined} />
      </Section>
      <Section title="Invite others" padded>
        <Invite code={company.code} invitation={invitation} />
      </Section>
    </Sheet>
  );
}
