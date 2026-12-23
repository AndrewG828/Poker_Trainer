/** Time as the table session needs it, so that tests can let it pass as they like. */
export interface Clock {
  /** For waiting, in ms: runs evenly, whatever happens to the date. */
  now(): number;
  /** For remembering: Unix time in ms. */
  date(): number;
  /** Calls once, after that many ms. Returns the function that calls it off. */
  after(ms: number, call: () => void): () => void;
}

export const systemClock: Clock = {
  now: () => performance.now(),
  date: () => Date.now(),
  after(ms, call) {
    const timer = setTimeout(call, ms);
    return () => clearTimeout(timer);
  },
};
