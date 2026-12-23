import { buyInOf } from '@/game/table';
import type { TableView } from '@/poker/types';
import { viewAt } from '@/poker/view';
import type { Bot, TableSetup } from '@/store/types';

/**
 * The table before the first hand: everybody has sat down with their chips, and
 * nobody has cards. Players without cards look the way they do after a fold.
 */
export function emptyTable(setup: TableSetup, bots: readonly Bot[]): TableView {
  const stack = buyInOf(setup);
  const people = [{ id: 'hero', name: 'You' }, ...bots];
  const view = viewAt(
    {
      id: 'empty',
      number: 0,
      button: 0,
      sb: Math.round(setup.bb / 2),
      bb: setup.bb,
      chip: 1,
      seats: people.map(({ id, name }) => ({ id, name, stack, hole: [0, 1] })),
      runout: [2, 3, 4, 5, 6],
    },
    [],
    0,
  );
  return { ...view, toAct: -1, seats: view.seats.map((seat) => ({ ...seat, hole: null, folded: true })) };
}
