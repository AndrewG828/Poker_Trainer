/** Which address of a computer leads other devices to it. */

/** Whether the name means the very computer that uses it, so that it leads nobody else there. */
export const isOnlyHere = (hostname: string): boolean => /^(localhost|.+\.localhost|127(\.\d+){3}|\[?::1\]?)$/i.test(hostname);

export interface NetworkAddress {
  readonly address: string;
  readonly family: string;
  readonly internal: boolean;
}

/** Networks at home and at work, the most common first, and then all others but those of a device that got no address. */
const NETWORKS = [/^192\.168\./, /^10\./, /^172\.(1[6-9]|2\d|3[01])\./, /^(?!169\.254\.)/];
/** Made by programs for themselves. */
const VIRTUAL = /^(docker|br-|veth|virbr|vmnet|vboxnet|vethernet|utun|tun|tap|bridge)/i;

/** The one that devices in the same network can most likely reach, or null. */
export function networkAddress(interfaces: Readonly<Record<string, readonly NetworkAddress[] | undefined>>): string | null {
  const found = Object.entries(interfaces)
    .filter(([name]) => !VIRTUAL.test(name))
    .flatMap(([, addresses]) => addresses ?? [])
    .filter(({ family, internal }) => family === 'IPv4' && !internal)
    .map(({ address }) => address);
  return NETWORKS.flatMap((network) => found.filter((address) => network.test(address)))[0] ?? null;
}
