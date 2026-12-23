// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { whenLoaded } from './whenLoaded';

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('@/ui/kit', () => ({ toast }));

const missing = () => Promise.reject(new TypeError('Importing a module script failed.'));
const open = vi.fn();
beforeEach(() => void [toast, open].forEach((mock) => mock.mockReset()));
afterEach(() => vi.restoreAllMocks());

it('opens what has arrived, without a word', async () => {
  whenLoaded(() => Promise.resolve(), open);
  await vi.waitFor(() => expect(open).toHaveBeenCalledTimes(1));
  expect(toast).not.toHaveBeenCalled();
});

it('offers a fresh start when something did not arrive, because asking again is no use in Safari', async () => {
  whenLoaded(missing, open);
  await vi.waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
  expect(toast.mock.lastCall).toEqual(['This did not load.', { action: { label: 'Load again', onPress: expect.any(Function) } }]);
  expect(open).not.toHaveBeenCalled();
});

it('does not offer it without a connection, because then all of the app would be gone', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  whenLoaded(missing, open);
  await vi.waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
  expect(toast.mock.lastCall).toEqual(['You are offline, and this is not here yet.']);
});
