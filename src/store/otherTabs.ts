/** What other tabs have taken away from this one. What they only add, `bankroll` and `savedSession` take in by themselves. */
import { wallet } from './bankroll';

export const {
  /** `startedAt` of the last table that was open here until it was closed in another tab, or lost its chips there. */
  closedElsewhere,
  /** Everything was replaced by a backup, or deleted. The hands and the bots on this page are from before, so it has to be loaded again. */
  isOutdated,
} = wallet;
