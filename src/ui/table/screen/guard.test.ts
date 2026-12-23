import { describe, expect, it } from 'vitest';
import { createGuard, NEXT_HAND_MS } from './guard';

describe('guard', () => {
  it('lets everything through until something changes', () => {
    expect(createGuard(() => 5000).lets(1)).toBe(true);
  });

  it('holds presses that began before the change or in the 300 ms after it', () => {
    let now = 1000;
    const guard = createGuard(() => now);
    guard.changed();
    expect(guard.lets(990)).toBe(false); // the finger was already down
    expect(guard.lets(1000)).toBe(false);
    expect(guard.lets(1299)).toBe(false);
    expect(guard.lets(1300)).toBe(true);
    now = 2000;
    guard.changed();
    expect(guard.lets(1300)).toBe(false);
    expect(guard.lets(2300)).toBe(true);
  });

  it('can be asked for more patience', () => {
    const guard = createGuard(() => 0);
    guard.changed();
    expect(guard.lets(400, NEXT_HAND_MS)).toBe(false);
    expect(guard.lets(600, NEXT_HAND_MS)).toBe(true);
  });
});
