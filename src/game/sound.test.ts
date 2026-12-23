// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { changeSettings, DEFAULT_SETTINGS, settings } from '@/store/settings';
import { createMixer, renderSound, SOUND_NAMES, type SoundName } from './sound';

/* ---- recipes ---- */

const RATE = 44_100;
const peakOf = (samples: Float32Array) => samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
const energy = (samples: Float32Array) => samples.reduce((sum, sample) => sum + sample * sample, 0);

/** Share of the energy that lies in a band, from a plain Fourier sum. */
function share(samples: Float32Array, from: number, to: number): number {
  const step = RATE / samples.length;
  let inside = 0;
  for (let k = Math.ceil(from / step); k * step < to; k++) {
    const angle = (2 * Math.PI * k) / samples.length;
    let re = 0;
    let im = 0;
    samples.forEach((sample, i) => {
      re += sample * Math.cos(angle * i);
      im += sample * Math.sin(angle * i);
    });
    inside += (2 * (re * re + im * im)) / samples.length;
  }
  return inside / energy(samples);
}

/** The loudest 100 ms, in dB. */
const loudness = (samples: Float32Array) => {
  const count = Math.round(0.1 * RATE);
  let sum = 0;
  let most = 0;
  samples.forEach((sample, i) => {
    sum += sample ** 2 - (i >= count ? samples[i - count] ** 2 : 0);
    most = Math.max(most, sum);
  });
  return 10 * Math.log10(most / count);
};

describe('recipes', () => {
  it.each(SOUND_NAMES)('%s starts and ends in silence, has no offset and never clips', (name) => {
    for (const rate of [RATE, 48_000]) {
      for (let variant = 0; variant < 6; variant++) {
        const samples = renderSound(name, rate, variant);
        const peak = peakOf(samples);
        expect(samples.every(Number.isFinite)).toBe(true);
        expect(peak).toBeGreaterThan(0.05);
        expect(peak).toBeLessThan(0.7);
        expect(Math.abs(samples[0])).toBe(0);
        expect(Math.abs(samples.at(-1)!)).toBe(0);
        // The last millisecond is far down already, so nothing is cut off.
        expect(peakOf(samples.slice(-rate / 1000))).toBeLessThan(0.01 * peak);
        expect(Math.abs(samples.reduce((sum, sample) => sum + sample, 0) / samples.length)).toBeLessThan(0.005 * peak);
      }
    }
  });

  it('is repeatable, and every variant is a little different', () => {
    expect(renderSound('chips', RATE, 2)).toEqual(renderSound('chips', RATE, 2));
    for (const name of ['deal', 'flip', 'chips', 'pot', 'check', 'fold', 'tick', 'detent'] as const) {
      expect(renderSound(name, RATE, 0)).not.toEqual(renderSound(name, RATE, 1));
    }
  });

  it('has the planned lengths', () => {
    const ms = (name: SoundName) => (1000 * renderSound(name, RATE).length) / RATE;
    for (const name of ['deal', 'flip', 'chips', 'check', 'fold', 'error'] as const) expect(ms(name)).toBeLessThan(300);
    expect(ms('pot')).toBeLessThan(450);
    expect(ms('allIn')).toBeLessThanOrEqual(501);
    expect(ms('turn')).toBeLessThanOrEqual(801);
    expect(ms('win')).toBeLessThanOrEqual(1101);
    expect(ms('tick')).toBeLessThan(20);
    expect(ms('detent')).toBeLessThan(10);
  });

  it('sounds like what it stands for', () => {
    // The bell: D5 and A5, and hardly anything else.
    const bell = renderSound('turn', RATE);
    expect(share(bell, 570, 605)).toBeGreaterThan(0.25);
    expect(share(bell, 860, 900)).toBeGreaterThan(0.45);
    // Cards and felt are air, the thump is low but not only bass, which phones cannot play.
    expect(share(renderSound('deal', RATE), 1000, 9000)).toBeGreaterThan(0.85);
    const thump = renderSound('allIn', RATE);
    expect(share(thump, 30, 900)).toBeGreaterThan(0.95);
    expect(share(thump, 250, 900)).toBeGreaterThan(0.15);
    expect(share(renderSound('check', RATE), 250, 1200)).toBeGreaterThan(0.6);
    // It falls while it fades: an octave lower at the end than at the start.
    const end = thump.slice(0.25 * RATE);
    expect(share(end, 50, 80)).toBeGreaterThan(4 * share(end, 110, 140));
  });

  it('keeps small things quiet', () => {
    const level = Object.fromEntries(SOUND_NAMES.map((name) => [name, loudness(renderSound(name, RATE))])) as Record<SoundName, number>;
    expect(level.detent).toBeLessThan(level.tick - 4);
    expect(level.tick).toBeLessThan(level.deal - 4);
    expect(Math.max(level.deal, level.fold)).toBeLessThan(level.chips - 3);
    expect(level.chips).toBeLessThan(level.turn);
    expect(Math.max(...Object.values(level))).toBeLessThan(-14);
  });
});

/* ---- mixer ---- */

class Node {
  readonly gain = new Param(1);
  readonly pan = new Param(0);
  readonly playbackRate = new Param(1);
  curve: Float32Array | null = null;
  connect = (next: Node) => next;
  disconnect = vi.fn();
}
/** As strict as the browser. */
const finite = (value: number): number => {
  if (!Number.isFinite(value)) throw new TypeError('The provided value is non-finite.');
  return value;
};
class Param {
  private now: number;
  constructor(value: number) {
    this.now = value;
  }
  get value() {
    return this.now;
  }
  set value(next: number) {
    this.now = finite(next);
  }
  setTargetAtTime = vi.fn((value: number) => {
    this.value = value;
  });
}
class Source extends Node {
  buffer: { readonly duration: number; readonly samples: Float32Array } | null = null;
  onended: (() => void) | null = null;
  start = vi.fn((at: number) => void finite(at));
  stop = vi.fn((at: number) => void finite(at));
}

class FakeContext {
  static made: FakeContext[] = [];
  currentTime = 0;
  sampleRate = 8000;
  state: 'suspended' | 'running' = 'running';
  readonly destination = new Node();
  readonly sources: Source[] = [];
  readonly gains: Node[] = [];
  readonly panners: Node[] = [];
  resume = vi.fn(async () => {
    this.state = 'running';
  });

  constructor() {
    FakeContext.made.push(this);
  }
  createGain = () => added(this.gains, new Node());
  createStereoPanner = () => added(this.panners, new Node());
  createWaveShaper = () => new Node();
  createBufferSource = () => added(this.sources, new Source());
  createBuffer = (_: number, length: number, rate: number) => ({
    duration: length / rate,
    samples: null as Float32Array | null,
    copyToChannel(samples: Float32Array) {
      this.samples = samples;
    },
  });

  /** Moves the clock and ends what is over. */
  wait(seconds: number) {
    this.currentTime += seconds;
    for (const source of this.sources) {
      const end = source.stop.mock.calls.at(-1)?.[0] ?? source.start.mock.calls[0][0] + source.buffer!.duration / source.playbackRate.value;
      if (end > this.currentTime) continue;
      source.onended?.();
      source.onended = null;
    }
  }
}
const added = <T>(list: T[], item: T): T => {
  list.push(item);
  return item;
};

describe('mixer', () => {
  let context: FakeContext;
  let mixer: ReturnType<typeof createMixer>;
  beforeEach(() => {
    context = new FakeContext();
    mixer = createMixer(context as unknown as BaseAudioContext);
  });
  const starts = () => context.sources.map((source) => source.start.mock.calls[0][0] as number);
  const stopped = () => context.sources.filter((source) => source.stop.mock.calls.length > 0).length;

  it('plays at the right time and place', () => {
    context.currentTime = 5;
    mixer.play('chips', { delay: 250, pan: 1, gain: 0.5 });
    mixer.play('win', { pan: -9 });
    expect(starts()).toEqual([5.25, 5]);
    expect(context.panners.map((panner) => panner.pan.value)).toEqual([0.6, -0.6]);
    const [, chips, win] = context.gains.map((gain) => gain.gain.value);
    expect(chips).toBeGreaterThan(0.5 * 0.84);
    expect(chips).toBeLessThan(0.5 * 1.19);
    // Notes stay exactly in tune and at their level.
    expect(win).toBe(1);
    expect(context.sources[1].playbackRate.value).toBe(1);
  });

  it('never plays the same variant twice in a row', () => {
    for (let i = 0; i < 60; i++) {
      mixer.play('chips');
      context.wait(1);
    }
    const played = context.sources.map((source) => source.buffer);
    expect(new Set(played).size).toBe(6);
    expect(played.every((buffer, i) => i === 0 || buffer !== played[i - 1])).toBe(true);
  });

  it('drops repetitions that come too fast', () => {
    for (let i = 0; i < 20; i++) mixer.play('detent', { delay: i * 5 });
    expect(starts().every((time, i, all) => i === 0 || time - all[i - 1] >= 0.02 - 1e-9)).toBe(true);
    expect(starts().length).toBe(5);
  });

  it('lets a whole deal wait without cutting any card off', () => {
    for (let i = 0; i < 16; i++) mixer.play('deal', { delay: i * 55 });
    expect(context.sources).toHaveLength(16);
    expect(stopped()).toBe(0);
  });

  it('plays at most four of a kind and ten in total, and ends the oldest first', () => {
    for (let i = 0; i < 6; i++) mixer.play('deal', { delay: i * 31 });
    expect(stopped()).toBe(2);
    // They fade out exactly when the fifth and the sixth begin.
    expect(context.sources[0].stop.mock.calls[0][0]).toBeCloseTo(4 * 0.031 + 0.015);
    expect(context.sources[1].stop.mock.calls[0][0]).toBeCloseTo(5 * 0.031 + 0.015);

    context = new FakeContext();
    mixer = createMixer(context as unknown as BaseAudioContext);
    for (const name of SOUND_NAMES) mixer.play(name);
    expect(context.sources).toHaveLength(12);
    expect(stopped()).toBe(2);
  });

  it('forgets voices that have ended', () => {
    for (let i = 0; i < 30; i++) {
      mixer.play('win');
      context.wait(2);
    }
    expect(stopped()).toBe(0);
    expect(context.panners.every((panner) => panner.disconnect.mock.calls.length === 1)).toBe(true);
  });

  it('goes quiet at once, waiting sounds included', () => {
    mixer.play('win');
    mixer.play('deal', { delay: 500 });
    context.wait(0.1);
    mixer.hush();
    for (const source of context.sources) expect(source.stop.mock.calls[0][0]).toBeCloseTo(0.115);
    context.wait(1);
    mixer.play('win');
    expect(context.sources[2].stop).not.toHaveBeenCalled();
  });

  it('lets the next deal be heard in full when the last one was skipped', () => {
    const deal = () => {
      for (let i = 0; i < 16; i++) mixer.play('deal', { delay: i * 55 });
    };
    deal();
    context.wait(0.09);
    mixer.hush();
    deal();
    expect(context.sources).toHaveLength(32);
    expect(starts().slice(16)).toEqual(starts().slice(0, 16).map((time) => time + 0.09));
  });

  it('takes broken numbers as if they had not been given, and never gets loud', () => {
    for (const broken of [NaN, Infinity, -Infinity]) {
      mixer.play('win', { pan: broken, gain: broken, delay: broken });
      expect(starts().at(-1)).toBe(context.currentTime);
      expect([context.panners.at(-1)!.pan.value, context.gains.at(-1)!.gain.value]).toEqual([0, 1]);
      context.wait(2);
    }
    const levelWith = (gain: number) => {
      mixer.play('win', { gain });
      context.wait(2);
      return context.gains.at(-1)!.gain.value;
    };
    expect([-3, 0, 0.5, 2, 1000].map(levelWith)).toEqual([0, 0, 0.5, 2, 2]);
  });

  it('turns half of the slider into half the loudness', () => {
    const level = (volume: number) => {
      mixer.setVolume(volume);
      return context.gains[0].gain.value;
    };
    expect(level(1)).toBeCloseTo(0.5);
    expect(20 * Math.log10(level(0.5) / level(1))).toBeCloseTo(-10, 0);
    expect(level(0)).toBe(0);
    expect(level(-1)).toBe(0);
    expect(level(7)).toBe(level(1));
    // A new mixer has its volume at once. A glide would make the very first sound too loud.
    createMixer(context as unknown as BaseAudioContext, 0.5);
    const first = context.gains.at(-1)!.gain;
    expect(20 * Math.log10(first.value / 0.5)).toBeCloseTo(-10, 0);
    expect(first.setTargetAtTime).not.toHaveBeenCalled();
  });

  it('leaves ordinary levels alone and rounds off sums that would clip', () => {
    const shaper = new Node();
    context.createWaveShaper = () => shaper;
    createMixer(context as unknown as BaseAudioContext);
    const curve = shaper.curve!;
    // As the browser reads it: −1..1 across the curve. The volume before it is halved.
    const out = (sum: number) => curve[Math.round(((sum / 2 + 1) / 2) * (curve.length - 1))];
    expect(out(0)).toBe(0);
    for (const sum of [-0.6, -0.25, 0.5, 0.7]) expect(out(sum)).toBeCloseTo(sum, 2);
    expect(out(2)).toBeLessThan(0.99);
    expect(out(-2)).toBeGreaterThan(-0.99);
    expect(curve.every((value, i) => i === 0 || value >= curve[i - 1])).toBe(true);
  });

  it('prepares every sound in small steps', () => {
    vi.useFakeTimers();
    const make = vi.spyOn(context, 'createBuffer');
    mixer.prepare();
    // Whatever moves after the first tap gets at least a frame between two of them.
    vi.advanceTimersByTime(17);
    expect(make).not.toHaveBeenCalled();
    for (let i = 1; i <= 3; i++) {
      vi.advanceTimersToNextTimer();
      expect(make).toHaveBeenCalledTimes(i);
      vi.advanceTimersByTime(17);
      expect(make).toHaveBeenCalledTimes(i);
    }
    vi.runAllTimers();
    const count = make.mock.calls.length;
    expect(count).toBeGreaterThan(20);
    for (const name of SOUND_NAMES) mixer.play(name);
    expect(make).toHaveBeenCalledTimes(count);
    vi.useRealTimers();
  });
});

/* ---- the app's own ---- */

describe('sound', () => {
  let touched: boolean;
  /** A fresh page: the module keeps one context for its whole life. */
  const page = async () => {
    vi.resetModules();
    const [{ sound }, store] = await Promise.all([import('./sound'), import('@/store/settings')]);
    return { sound, ...store };
  };
  const context = () => FakeContext.made[0];

  beforeEach(() => {
    settings.set(DEFAULT_SETTINGS);
    localStorage.clear();
    touched = true;
    FakeContext.made = [];
    vi.stubGlobal('AudioContext', FakeContext);
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { get hasBeenActive() { return touched; } } });
  });

  it('waits for the first touch of the page', async () => {
    const { sound } = await page();
    touched = false;
    sound.play('tick');
    sound.unlock();
    expect(FakeContext.made).toHaveLength(0);
    touched = true;
    sound.play('tick');
    sound.play('chips');
    expect(FakeContext.made).toHaveLength(1);
    expect(context().sources).toHaveLength(2);
  });

  it('does nothing without Web Audio', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const { sound } = await page();
    expect(() => {
      sound.unlock();
      sound.play('win');
      sound.hush();
    }).not.toThrow();
  });

  it('stays silent when the audio system refuses', async () => {
    vi.stubGlobal('AudioContext', function AudioContext() {
      throw new DOMException('No hardware.', 'NotSupportedError');
    });
    const { sound } = await page();
    expect(() => {
      sound.play('tick');
      sound.unlock();
    }).not.toThrow();
  });

  it('plays what was asked for while the sound was waking up, unless that took too long', async () => {
    const { sound } = await page();
    sound.unlock();
    const { resume } = context();
    context().state = 'suspended';
    sound.play('chips');
    expect(context().sources).toHaveLength(0);
    await vi.waitFor(() => expect(context().sources).toHaveLength(1));

    // Asleep until the player comes back, much later.
    context().state = 'suspended';
    let wake = () => {};
    resume.mockImplementationOnce(() => new Promise<void>((resolve) => (wake = resolve)));
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
    sound.play('turn');
    clock.mockReturnValue(1500);
    wake();
    await Promise.resolve();
    await Promise.resolve();
    expect(context().sources).toHaveLength(1);
    clock.mockRestore();
  });

  it('stays silent when it was switched off while the sound was waking up', async () => {
    const { sound } = await page();
    sound.unlock();
    context().state = 'suspended';
    sound.play('win');
    sound.setEnabled(false);
    await vi.waitFor(() => expect(context().state).toBe('running'));
    await Promise.resolve();
    expect(context().sources).toHaveLength(0);
  });

  it('keeps its volume when it gets a broken one', async () => {
    const { sound } = await page();
    sound.setVolume(NaN);
    sound.play('win');
    const master = context().gains[0].gain;
    expect(master.value).toBeCloseTo(0.5 * 0.6 ** (5 / 3));
    for (const broken of [NaN, Infinity]) sound.setVolume(broken);
    expect(master.value).toBeCloseTo(0.5 * 0.6 ** (5 / 3));
  });

  it('follows the settings', async () => {
    const { sound, changeSettings: change } = await page();
    sound.play('win');
    const master = context().gains[0].gain;
    expect(master.value).toBeCloseTo(0.5 * 0.6 ** (5 / 3));
    change({ volume: 0.25 });
    expect(master.value).toBeCloseTo(0.5 * 0.25 ** (5 / 3));
    change({ sound: false });
    expect(context().sources[0].stop).toHaveBeenCalled();
    sound.play('win', { delay: 400 });
    expect(context().sources).toHaveLength(1);
    change({ sound: true });
    sound.play('win', { delay: 400 });
    expect(context().sources).toHaveLength(2);
  });

  it('does not touch the audio system while it is switched off', async () => {
    changeSettings({ sound: false });
    const { sound, settings: stored } = await page();
    expect(stored.get().sound).toBe(false);
    sound.unlock();
    sound.play('tick');
    expect(FakeContext.made).toHaveLength(0);
  });
});
