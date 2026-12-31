import { whenVisible } from '@/followOtherTabs';
import { parseRoute, toast } from '@/ui/kit';
import { friendsTable } from './table';
import { TROUBLES } from './words';

/** Says that the table with friends is gone to somebody who looks at another screen. On its own screen it is to be read there. Returns the function that stops it. */
export function tellOfTheEnd(): () => void {
  let last = friendsTable.get().trouble;
  return friendsTable.subscribe(() => {
    const { trouble } = friendsTable.get();
    const isNews = trouble !== last && (trouble === 'closed' || trouble === 'removed');
    last = trouble;
    if (isNews && parseRoute(location.hash).screen !== 'friends') whenVisible(() => toast(`${TROUBLES[trouble].title}. ${TROUBLES[trouble].text}`, { ms: 6000 }));
  });
}
