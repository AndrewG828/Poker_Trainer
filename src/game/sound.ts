/**
 * Every sound of the app, computed from sines and noise: nothing to download, and
 * no two chips sound quite the same. Dry, soft and short, like a good table in a
 * quiet room.
 *
 * Three parts: the recipes (`renderSound`, plain numbers, no browser needed), the
 * mixer that plays them through an audio context, and `sound` for the app.
 */
import { seededRng, type Rng } from '@/poker/cards';
import { settings } from '@/store/settings';
import { audio } from '@/ui/kit/ios';

export type SoundName =
  /** A card slides over the felt. */
  | 'deal'
  /** A card turns over. */
  | 'flip'
  /** A bet: two or three clay chips. */
  | 'chips'
  /** All bets are pushed into the pot. */
  | 'pot'
  /** Two knuckles on felt. */
  | 'check'
  | 'fold'
  /** It is the player's turn. */
  | 'turn'
  | 'win'
  | 'allIn'
  /** A button. */
  | 'tick'
  /** A step of a slider. */
  | 'detent'
  | 'error';

/* ------------------------------------------------------------------ */
/* Drawing sounds                                                      */
/* ------------------------------------------------------------------ */

interface Ring {
  /** Seconds from the start. */
  readonly at?: number;
  readonly hz: number;
  /** Slides to this pitch, with `glide` as the time constant. */
  readonly to?: number;
  readonly glide?: number;
  readonly level: number;
  /** Seconds until it is down to 37%. */
  readonly decay: number;
  readonly attack?: number;
}

interface Hiss {
  readonly at?: number;
  readonly length: number;
  /** Middle of the band, over the course of the noise from 0 to 1. */
  readonly hz: (t: number) => number;
  readonly level: (t: number) => number;
}

/** Pitches that move are brought up to date this often, in samples: far too often to be heard. */
const STEP = 16;

/** Band-pass after A. Simper, which stays stable while its frequency moves. `tuning` is tan(π · hz / rate). */
function bandPass() {
  const damping = 1.4;
  let a = 0;
  let b = 0;
  return (input: number, tuning: number): number => {
    const gain = 1 / (1 + tuning * (tuning + damping));
    const band = gain * (a + tuning * (input - b));
    const low = b + tuning * band;
    a = 2 * band - a;
    b = 2 * low - b;
    return damping * band;
  };
}

class Tape {
  readonly samples: Float32Array<ArrayBuffer>;

  constructor(
    seconds: number,
    readonly rate: number,
    readonly rng: Rng,
  ) {
    this.samples = new Float32Array(Math.round(seconds * rate));
  }

  between(low: number, high: number): number {
    return low + (high - low) * this.rng.unit();
  }

  /** One way a solid body vibrates after a touch: a sine that dies away. */
  ring({ at = 0, hz, to = hz, glide = 0.05, level, decay, attack = 0.0006 }: Ring): void {
    const { samples, rate } = this;
    const start = Math.round(at * rate);
    const fade = Math.exp(-1 / (decay * rate));
    // The sine is the height of a pointer that turns and shrinks, which is much faster than Math.sin.
    let x = level;
    let y = 0;
    let turnX = 0;
    let turnY = 0;
    for (let from = 0; start + from < samples.length && Math.abs(x) + Math.abs(y) >= 1e-5; from += STEP) {
      if (from === 0 || hz !== to) {
        const angle = (2 * Math.PI * (to + (hz - to) * Math.exp(-from / (glide * rate)))) / rate;
        turnX = fade * Math.cos(angle);
        turnY = fade * Math.sin(angle);
      }
      const end = Math.min(from + STEP, samples.length - start);
      for (let i = from; i < end; i++) {
        samples[start + i] += Math.min(1, i / (attack * rate)) * y;
        const next = x * turnX - y * turnY;
        y = x * turnY + y * turnX;
        x = next;
      }
    }
  }

  /** Air, paper or felt: noise in a band that may move. */
  hiss({ at = 0, length, hz, level }: Hiss): void {
    const { samples, rate, rng } = this;
    const start = Math.round(at * rate);
    const count = Math.min(Math.round(length * rate), samples.length - start);
    const first = bandPass();
    const second = bandPass();
    let tuning = 0;
    for (let i = 0; i < count; i++) {
      if (i % STEP === 0) tuning = Math.tan(Math.PI * Math.min(0.4, hz(i / count) / rate));
      samples[start + i] += level(i / count) * second(first(2 * rng.unit() - 1, tuning), tuning);
    }
  }
}

/** From one value to another, evenly for the ear. */
const sweep = (from: number, to: number) => (t: number) => from * (to / from) ** t;
/** Swells until `top` and fades to nothing, both softly. */
const swell = (top: number) => (t: number) => Math.sin((Math.PI / 2) * (t < top ? t / top : (1 - t) / (1 - top))) ** 2;
/** Starts at once and dies away. */
const burst = (t: number) => (1 - t) ** 3;

/* ------------------------------------------------------------------ */
/* Recipes                                                             */
/* ------------------------------------------------------------------ */

/** Two clay chips touch. Their overtones are not in tune with each other, as in any flat disc. */
function clink(tape: Tape, at: number, level: number): void {
  const hz = tape.between(2500, 3200);
  tape.hiss({ at, length: 0.004, hz: () => 4200, level: (t) => 1.6 * level * burst(t) });
  // The body of the chip. Without it they sound like glass.
  tape.ring({ at, hz: tape.between(820, 980), level: 0.55 * level, decay: 0.006 });
  [
    [1, 1, 0.011],
    [1.52, 0.6, 0.008],
    [2.08, 0.34, 0.006],
    [2.71, 0.18, 0.004],
  ].forEach(([ratio, share, decay]) => tape.ring({ at, hz: hz * ratio, level: level * share * tape.between(0.7, 1.2), decay }));
}

function knock(tape: Tape, at: number, level: number): void {
  const tune = tape.between(0.96, 1.04);
  tape.hiss({ at, length: 0.009, hz: () => 1100, level: (t) => 1.2 * level * burst(t) });
  [
    [126, 0.4, 0.028],
    [214, 0.65, 0.022],
    [368, 1, 0.018],
    [590, 0.8, 0.013],
    [905, 0.4, 0.008],
  ].forEach(([hz, share, decay]) => tape.ring({ at, hz: hz * tune, level: level * share, decay, attack: 0.0012 }));
}

function bell(tape: Tape, at: number, hz: number, level: number): void {
  [
    [1, 1, 0.17],
    [2, 0.16, 0.11],
    [3.01, 0.05, 0.06],
    [4.17, 0.03, 0.035],
  ].forEach(([ratio, share, decay]) => tape.ring({ at, hz: hz * ratio, level: level * share, decay, attack: 0.008 }));
}

interface Recipe {
  /** Seconds. */
  readonly length: number;
  /** Highest sample. Together they are balanced by ear-weighted loudness: taps far below the chord, nothing loud. */
  readonly peak: number;
  readonly variants: number;
  /** Shortest time between two starts, in seconds. Anything closer would only blur. */
  readonly gap: number;
  /** Slightly different pitch and level each time. Not for notes. */
  readonly loose: boolean;
  readonly draw: (tape: Tape) => void;
}

const RECIPES: Readonly<Record<SoundName, Recipe>> = {
  deal: {
    length: 0.17,
    peak: 0.12,
    variants: 4,
    gap: 0.03,
    loose: true,
    draw(tape) {
      tape.hiss({ length: 0.135, hz: sweep(tape.between(3700, 4500), 1700), level: swell(0.22) });
      tape.hiss({ at: 0.118, length: 0.02, hz: () => 1300, level: (t) => 0.5 * burst(t) });
      tape.ring({ at: 0.118, hz: 300, to: 220, level: 0.12, decay: 0.012, attack: 0.002 });
    },
  },
  flip: {
    length: 0.12,
    peak: 0.28,
    variants: 3,
    gap: 0.04,
    loose: true,
    draw(tape) {
      tape.hiss({ length: 0.05, hz: sweep(2400, 6000), level: (t) => 0.6 * swell(0.7)(t) });
      const at = tape.between(0.043, 0.049);
      tape.hiss({ at, length: 0.04, hz: sweep(3000, 1300), level: burst });
      tape.ring({ at, hz: 330, to: 240, level: 0.3, decay: 0.012, attack: 0.001 });
      tape.ring({ at, hz: 690, level: 0.16, decay: 0.006, attack: 0.001 });
    },
  },
  chips: {
    length: 0.19,
    peak: 0.39,
    variants: 6,
    gap: 0.03,
    loose: true,
    draw(tape) {
      clink(tape, 0, tape.between(0.8, 1));
      const second = tape.between(0.036, 0.056);
      clink(tape, second, tape.between(0.55, 0.8));
      if (tape.rng.unit() < 0.6) clink(tape, second + tape.between(0.034, 0.06), tape.between(0.3, 0.5));
    },
  },
  pot: {
    length: 0.42,
    peak: 0.4,
    variants: 3,
    gap: 0.2,
    loose: true,
    draw(tape) {
      tape.hiss({ length: 0.34, hz: sweep(1500, 700), level: (t) => 0.5 * swell(0.3)(t) });
      // They touch more and more rarely, and settle.
      let at = 0.02;
      for (let i = 0; i < 8; i++) {
        clink(tape, at, tape.between(0.35, 0.75) * (1 - i / 14));
        at += tape.between(0.018, 0.03) + 0.0055 * i;
      }
    },
  },
  check: {
    length: 0.26,
    peak: 0.5,
    variants: 3,
    gap: 0.1,
    loose: true,
    draw(tape) {
      knock(tape, 0, 1);
      knock(tape, tape.between(0.112, 0.124), 0.8);
    },
  },
  fold: {
    length: 0.23,
    peak: 0.095,
    variants: 3,
    gap: 0.06,
    loose: true,
    draw: (tape) => tape.hiss({ length: 0.225, hz: sweep(2800, 900), level: swell(0.3) }),
  },
  turn: {
    length: 0.8,
    peak: 0.28,
    variants: 1,
    gap: 0.3,
    loose: false,
    draw(tape) {
      // D5 and A5: an open fifth asks without alarming.
      bell(tape, 0, 587.33, 0.75);
      bell(tape, 0.125, 880, 0.9);
    },
  },
  win: {
    length: 1.1,
    peak: 0.37,
    variants: 1,
    gap: 0.3,
    loose: false,
    draw(tape) {
      // D major, strummed softly: D3 D4 F#4 A4 D5.
      [146.83, 293.66, 369.99, 440, 587.33].forEach((hz, i) =>
        [
          [1, 1, 0.24],
          [2, 0.24, 0.16],
          [3, 0.07, 0.1],
        ].forEach(([ratio, share, decay]) =>
          tape.ring({ at: 0.024 * i, hz: hz * ratio, level: share * (i === 0 ? 0.55 : 0.8 - 0.08 * i), decay: decay * (1.15 - 0.09 * i), attack: 0.014 }),
        ),
      );
    },
  },
  allIn: {
    length: 0.5,
    peak: 0.62,
    variants: 1,
    gap: 0.2,
    loose: false,
    draw(tape) {
      // The overtones carry it on phones, whose speakers have no bass.
      tape.ring({ hz: 124, to: 62, glide: 0.045, level: 0.8, decay: 0.095, attack: 0.006 });
      tape.ring({ hz: 248, to: 140, glide: 0.05, level: 0.75, decay: 0.07, attack: 0.005 });
      tape.ring({ hz: 496, to: 300, glide: 0.05, level: 0.6, decay: 0.055, attack: 0.004 });
      tape.ring({ hz: 744, to: 460, glide: 0.05, level: 0.22, decay: 0.035, attack: 0.004 });
      tape.hiss({ length: 0.05, hz: sweep(900, 400), level: (t) => 0.8 * burst(t) });
    },
  },
  tick: {
    length: 0.016,
    peak: 0.2,
    variants: 2,
    gap: 0.03,
    loose: true,
    draw(tape) {
      tape.ring({ hz: tape.between(1850, 1950), level: 1, decay: 0.0024 });
      tape.ring({ hz: 3100, level: 0.35, decay: 0.0013 });
    },
  },
  detent: {
    length: 0.009,
    peak: 0.11,
    variants: 2,
    gap: 0.02,
    loose: true,
    draw: (tape) => tape.ring({ hz: tape.between(2450, 2600), level: 1, decay: 0.0014, attack: 0.0004 }),
  },
  error: {
    length: 0.28,
    peak: 0.39,
    variants: 1,
    gap: 0.2,
    loose: false,
    draw(tape) {
      // C4 and A flat 3, with a hand on the strings.
      [
        [261.63, 0],
        [207.65, 0.095],
      ].forEach(([hz, at]) =>
        [
          [1, 1, 0.04],
          [2, 0.7, 0.032],
          [3, 0.3, 0.022],
          [4, 0.1, 0.014],
        ].forEach(([ratio, share, decay]) => tape.ring({ at, hz: hz * ratio, level: share, decay, attack: 0.004 })),
      );
    },
  },
};

export const SOUND_NAMES = Object.keys(RECIPES) as readonly SoundName[];

/** One sound as samples between −1 and 1. The same variant always gives the same samples. */
export function renderSound(name: SoundName, rate: number, variant = 0): Float32Array<ArrayBuffer> {
  const { length, peak, draw } = RECIPES[name];
  const tape = new Tape(length, rate, seededRng(1 + variant));
  draw(tape);
  return finished(tape, peak);
}

/** Takes out the slow drift below 25 Hz, brings both ends to zero and sets the level. */
function finished({ samples, rate }: Tape, peak: number): Float32Array<ArrayBuffer> {
  const keep = Math.exp((-2 * Math.PI * 25) / rate);
  let before = 0;
  let level = 0;
  for (let i = 0; i < samples.length; i++) {
    level = keep * level + samples[i] - before;
    before = samples[i];
    samples[i] = level;
  }
  const last = samples.length - 1;
  const rise = 0.0003 * rate;
  const fall = 0.2 * samples.length;
  let highest = 0;
  for (let i = 0; i <= last; i++) {
    samples[i] *= Math.min(1, i / rise) * Math.sin((Math.PI / 2) * Math.min(1, (last - i) / fall)) ** 2;
    highest = Math.max(highest, Math.abs(samples[i]));
  }
  return samples.map((sample) => (sample * peak) / highest);
}

/* ------------------------------------------------------------------ */
/* Mixer                                                               */
/* ------------------------------------------------------------------ */

export interface PlayOptions {
  /** Where on the table it happens: −1 left, 0 middle, 1 right. */
  readonly pan?: number;
  /** 0..2, and 1 is the level it was made for. */
  readonly gain?: number;
  /** ms from now. */
  readonly delay?: number;
}

interface Voice {
  readonly name: SoundName;
  readonly source: AudioBufferSourceNode;
  readonly level: GainNode;
  readonly start: number;
  /** Moves forward when the voice has to make room for another one. */
  end: number;
}

/** So many sounds at once, of one kind and in total. More only makes noise. */
const MOST_OF_A_KIND = 4;
const MOST_VOICES = 10;
/** Seconds. Short enough not to be heard as a fade, long enough not to click. */
const RELEASE = 0.015;
/** ms between two sounds that are rendered ahead of time. The longest takes a slow phone about 25 ms. */
const BREATH = 40;
/** Seats at the edge of the table stay well inside the stereo image. */
const WIDTH = 0.6;

/** Leaves everything below 0.7 alone and bends what is louder, so that sounds on top of each other never crackle. */
const limited = (x: number): number => {
  const over = Math.abs(x) - 0.7;
  return over <= 0 ? x : Math.sign(x) * (0.7 + 0.28 * Math.tanh(over / 0.28));
};
/** The curve reaches up to ±2, which is why the volume in front of it is halved. */
const LIMITER = Float32Array.from({ length: 2049 }, (_, i) => limited((i - 1024) / 512));
const between = (low: number, value: number, high: number): number => Math.min(high, Math.max(low, value));
/** Web Audio throws at the result of a division by zero. Here it counts as if nothing had been given. */
const given = (value: number, usual: number): number => (Number.isFinite(value) ? value : usual);
/** For a slider from 0 to 1: half of it sounds half as loud. */
const amplitude = (volume: number): number => 0.5 * between(0, volume, 1) ** (5 / 3);

export function createMixer(context: BaseAudioContext, volume = 1) {
  const master = context.createGain();
  const limiter = context.createWaveShaper();
  limiter.curve = LIMITER;
  master.connect(limiter).connect(context.destination);
  master.gain.value = amplitude(volume);

  const buffers = new Map<string, AudioBuffer>();
  const recent = new Map<SoundName, readonly number[]>();
  const lastVariant = new Map<SoundName, number>();
  let voices: readonly Voice[] = [];

  const bufferOf = (name: SoundName, variant: number): AudioBuffer => {
    const key = `${name} ${variant}`;
    const known = buffers.get(key);
    if (known) return known;
    const samples = renderSound(name, context.sampleRate, variant);
    const buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.copyToChannel(samples, 0);
    buffers.set(key, buffer);
    return buffer;
  };

  /** Any variant but the last one. */
  const nextVariant = (name: SoundName): number => {
    const { variants } = RECIPES[name];
    const last = lastVariant.get(name) ?? 0;
    const next = variants === 1 ? 0 : (last + 1 + Math.floor(Math.random() * (variants - 1))) % variants;
    lastVariant.set(name, next);
    return next;
  };

  const release = (voice: Voice, at: number) => {
    voice.level.gain.setTargetAtTime(0, at, RELEASE / 6);
    voice.source.stop(at + RELEASE);
    voice.end = at;
  };

  return {
    play(name: SoundName, { pan = 0, gain = 1, delay = 0 }: PlayOptions = {}): void {
      const { gap, loose } = RECIPES[name];
      const now = context.currentTime;
      const start = now + Math.max(0, given(delay, 0)) / 1000;
      const starts = (recent.get(name) ?? []).filter((time) => time > now - 1);
      if (starts.some((time) => Math.abs(time - start) < gap)) return;
      recent.set(name, [...starts, start]);

      const buffer = bufferOf(name, nextVariant(name));
      const rate = loose ? 0.97 + 0.06 * Math.random() : 1;
      const end = start + buffer.duration / rate;
      // Only what sounds at the same time counts. A whole round of cards may be waiting.
      const together = voices.filter((voice) => voice.start < end && voice.end > start);
      const alike = together.filter((voice) => voice.name === name);
      const oldest = alike.length >= MOST_OF_A_KIND ? alike[0] : together.length >= MOST_VOICES ? together[0] : null;
      if (oldest) release(oldest, Math.max(start, oldest.start));

      const source = context.createBufferSource();
      const level = context.createGain();
      const place = context.createStereoPanner();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      level.gain.value = between(0, given(gain, 1), 2) * (loose ? 10 ** ((3 * Math.random() - 1.5) / 20) : 1);
      place.pan.value = WIDTH * between(-1, given(pan, 0), 1);
      source.connect(level).connect(place).connect(master);
      const voice: Voice = { name, source, level, start, end };
      voices = [...voices, voice];
      source.onended = () => {
        voices = voices.filter((other) => other !== voice);
        place.disconnect();
      };
      source.start(start);
    },

    /** Fades out what is playing and drops what was still to come. */
    hush(): void {
      for (const voice of voices) release(voice, context.currentTime);
      // What never sounded must not keep the next deal from being heard.
      recent.clear();
    },

    /** 0..1 */
    setVolume(next: number): void {
      master.gain.setTargetAtTime(amplitude(next), context.currentTime, 0.015);
    },

    /** Renders everything ahead of time. The pauses belong to the animation that the first tap has started. */
    prepare(): void {
      const waiting = SOUND_NAMES.flatMap((name) => Array.from({ length: RECIPES[name].variants }, (_, variant) => ({ name, variant })));
      const step = () => {
        const next = waiting.shift();
        if (!next) return;
        bufferOf(next.name, next.variant);
        setTimeout(step, BREATH);
      };
      setTimeout(step, BREATH);
    },
  };
}

/* ------------------------------------------------------------------ */
/* For the app                                                         */
/* ------------------------------------------------------------------ */

/** A sound that comes later than this no longer belongs to what is on screen. */
const LATEST = 200;

let mixer: ReturnType<typeof createMixer> | null = null;
let enabled = true;
let volume = 1;

/** Browsers keep an audio context silent until the player has touched the page once, so it is not created before. */
function wake(): ReturnType<typeof createMixer> | null {
  if (mixer) return mixer;
  if (typeof AudioContext === 'undefined' || navigator.userActivation?.hasBeenActive === false) return null;
  try {
    mixer = createMixer(audio(), volume);
  } catch {
    // No sound hardware, or too many pages use it. Silence must not break the button that was pressed.
    return null;
  }
  mixer.prepare();
  return mixer;
}

export const sound = {
  /** Never throws and never waits. Without permission to play, or when switched off, nothing happens. */
  play(name: SoundName, options?: PlayOptions): void {
    const ready = enabled && wake();
    if (!ready) return;
    const context = audio();
    if (context.state === 'running') return ready.play(name, options);
    const asked = performance.now();
    context.resume().then(
      () => {
        if (enabled && performance.now() - asked < LATEST) ready.play(name, options);
      },
      () => {},
    );
  },

  /** Call it on the first tap, on "Play" for example. Later taps wake the sound up again by themselves. */
  unlock(): void {
    if (enabled && wake()) audio().resume().catch(() => {});
  },

  /** When an animation is skipped: fades out what is playing and drops what was still to come. */
  hush(): void {
    mixer?.hush();
  },

  setEnabled(on: boolean): void {
    enabled = on;
    if (!on) mixer?.hush();
  },

  /** 0..1 */
  setVolume(next: number): void {
    volume = given(next, volume);
    mixer?.setVolume(volume);
  },
};

/** The player's settings decide, from the start and after every change. */
function followSettings(): void {
  const { sound: on, volume: level } = settings.get();
  sound.setEnabled(on);
  sound.setVolume(level);
}
followSettings();
settings.subscribe(followSettings);
