import { useState } from 'react';
import { useRoute } from '@/ui/kit';
import type { Route } from '@/ui/kit';

/** The query of a main screen. The screen is still there for a moment after the address has changed to another one, and must not change then. */
export function useOwnQuery(screen: Route['screen']): Route['query'] {
  const route = useRoute();
  const isOwn = route.screen === screen && route.id === null;
  const [own, setOwn] = useState(route.query);
  if (isOwn && own !== route.query) setOwn(route.query);
  return isOwn ? route.query : own;
}
