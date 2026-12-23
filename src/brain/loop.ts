/** Long work in short slices, so that messages get through in between. */
import type { Engine } from './engine';

/** Shorter than two frames, and long enough that the pauses hardly count. */
export const SLICE_MS = 25;

const channel = new MessageChannel();
const waiting: (() => void)[] = [];
channel.port1.onmessage = () => waiting.shift()?.();
// Node would otherwise never exit.
(channel.port1 as { unref?: () => void }).unref?.();

/** Lets everything else that is waiting run first. Unlike `setTimeout`, it is not held back by browsers. */
const pause = (): Promise<void> =>
  new Promise((done) => {
    waiting.push(done);
    channel.port2.postMessage(0);
  });

export class Loop {
  private isRunning = false;

  /** `step` does one slice of work and returns false once there is nothing left to do. */
  constructor(
    private readonly step: () => boolean,
    private readonly onFailure: (error: unknown) => void,
  ) {}

  /** To be called whenever there may be something to do. */
  wake(): void {
    if (!this.isRunning) void this.run();
  }

  private async run(): Promise<void> {
    this.isRunning = true;
    try {
      await pause();
      while (this.step()) await pause();
    } catch (error) {
      this.onFailure(error);
    } finally {
      this.isRunning = false;
    }
  }
}

/** Runs an engine for one slice at a time and learns how fast this device is. */
export class Pace {
  /** Work units (see `Engine.weight`) per millisecond. A cautious first guess. */
  private speed = 1.5e5;

  constructor(private readonly now: () => number) {}

  /** Never goes beyond `target` rounds in all, so that the results do not depend on the speed of the device. */
  slice(engine: Engine, target: number, progress = 0): void {
    const work = Math.max(1, engine.weight);
    const missing = Math.max(1, Math.ceil(target) - engine.iterations);
    const rounds = Math.min(missing, Math.max(1, Math.round((SLICE_MS * this.speed) / work)));
    const start = this.now();
    engine.run(rounds, progress);
    const ms = Math.max(0.2, this.now() - start);
    this.speed = 0.7 * this.speed + 0.3 * ((rounds * work) / ms);
  }
}
