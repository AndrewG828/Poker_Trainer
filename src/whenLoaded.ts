import { toast } from '@/ui/kit';

/** Opens a sheet once its code is here. When that does not come, the screen below stays as it is and says so. */
export function whenLoaded(load: () => Promise<unknown>, open: () => void): void {
  load().then(open, () => toast('This did not load. Please check your connection and try again.'));
}
