import { toast } from '@/ui/kit';

/**
 * Says that some code of the app did not arrive. To ask for it again would be no use: Safari remembers that it was not
 * there. The way out is a fresh start, and that one needs the connection.
 */
export function sayMissing(what: string): void {
  if (navigator.onLine) toast(`${what} did not load.`, { action: { label: 'Load again', onPress: () => location.reload() } });
  else toast(`You are offline, and ${what.toLowerCase()} is not here yet.`);
}

/** Opens a sheet once its code is here. When that does not come, the screen below stays as it is and says so. */
export function whenLoaded(load: () => Promise<unknown>, open: () => void): void {
  load().then(open, () => sayMissing('This'));
}
