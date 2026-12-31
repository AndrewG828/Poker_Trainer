import { describe, expect, it } from 'vitest';
import { isOnlyHere, networkAddress, type NetworkAddress } from './address';

const at = (address: string, internal = false, family = 'IPv4'): NetworkAddress => ({ address, internal, family });

describe('the address for the others', () => {
  it('knows the names every computer has for itself', () => {
    expect(['localhost', 'app.localhost', '127.0.0.1', '127.1.2.3', '::1', '[::1]'].filter((name) => !isOnlyHere(name))).toEqual([]);
    expect(['192.168.1.5', 'example.org', 'localhost.example.org', '1270.0.0.1', 'mylocalhost'].filter(isOnlyHere)).toEqual([]);
  });

  it('is the one in the home network, not one that a program has made up', () => {
    const lo = [at('127.0.0.1', true), at('::1', true, 'IPv6')];
    expect(networkAddress({ lo, docker0: [at('172.17.0.1')], en0: [at('fe80::1', false, 'IPv6'), at('10.0.0.8')], en7: [at('192.168.1.5')] })).toBe('192.168.1.5');
    expect(networkAddress({ lo, 'br-4f': [at('172.18.0.1')], eth0: [at('172.20.4.4')] })).toBe('172.20.4.4');
    expect(networkAddress({ lo, wlan0: [at('128.84.7.7')] })).toBe('128.84.7.7');
    expect(networkAddress({ lo, wlan0: [at('169.254.3.3')], eth1: undefined })).toBeNull();
  });
});
