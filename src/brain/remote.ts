/** Calling the methods of an object on the other side of a message port. */

/** What a `Worker`, the inside of one, and a `MessagePort` have in common. */
export interface Port {
  postMessage(message: unknown): void;
  onmessage: ((event: MessageEvent) => void) | null;
}

interface Call {
  readonly id: number;
  readonly name: string;
  readonly args: readonly unknown[];
}

type Reply =
  | { readonly id: number; readonly kind: 'done'; readonly value: unknown }
  | { readonly id: number; readonly kind: 'failed'; readonly message: string }
  /** Something to look at before the call is finished. */
  | { readonly id: number; readonly kind: 'part'; readonly part: readonly unknown[] };

/** Instead of a call: is anybody there? It is answered with the same id. */
const KNOCK = 0;
/** While somebody owes an answer, we knock this often, and after so many knocks without any sign of life nobody is there. */
const KNOCK_MS = 2500;
const LAST_KNOCK = 6;

/** Answers calls. Methods get a function as their last argument to report parts of the result early. */
export function serve(port: Port, target: object): void {
  const methods = target as Readonly<Record<string, (...args: unknown[]) => unknown>>;
  port.onmessage = async ({ data }: MessageEvent<Call>) => {
    const { id, name, args } = data;
    const reply = (message: Reply): void => port.postMessage(message);
    if (id === KNOCK) return reply({ id, kind: 'done', value: null });
    try {
      const value = await methods[name](...args, (...part: unknown[]) => reply({ id, kind: 'part', part }));
      reply({ id, kind: 'done', value });
    } catch (error) {
      reply({ id, kind: 'failed', message: error instanceof Error ? error.message : String(error) });
    }
  };
}

type Result<M> = M extends (...args: never[]) => infer R ? Awaited<R> : never;

/** What the caller passes: everything but the reporting function, which `serve` adds. */
type Arguments<M> = M extends (...args: infer All) => unknown
  ? All extends [...infer Rest, infer Last]
    ? Last extends (...part: never[]) => void
      ? Rest
      : All
    : All
  : never;

export class Remote<T extends object> {
  private last = KNOCK;
  private knocks = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly open = new Map<
    number,
    { resolve: (value: never) => void; reject: (error: Error) => void; onPart: (...part: never[]) => void }
  >();

  /** `onSilence` is told when the other side has stopped answering. Phones end workers without a word to save memory. */
  constructor(
    private readonly port: Port,
    private readonly onSilence: (error: Error) => void = (error) => this.fail(error),
  ) {
    port.onmessage = ({ data }: MessageEvent<Reply>) => {
      this.knocks = 0;
      const call = this.open.get(data.id);
      if (!call) return;
      if (data.kind === 'part') {
        call.onPart(...(data.part as never[]));
        return;
      }
      this.open.delete(data.id);
      if (data.kind === 'done') call.resolve(data.value as never);
      else call.reject(new Error(data.message));
    };
  }

  call<K extends keyof T & string>(
    name: K,
    args: Arguments<T[K]>,
    onPart: (...part: never[]) => void = () => {},
  ): Promise<Result<T[K]>> {
    const id = ++this.last;
    return new Promise((resolve, reject) => {
      this.open.set(id, { resolve, reject, onPart });
      this.port.postMessage({ id, name, args } satisfies Call);
      this.timer ??= setInterval(() => this.knock(), KNOCK_MS);
    });
  }

  /** Counts knocks and not time, which goes on while a phone sleeps. */
  private knock(): void {
    if (this.open.size === 0) this.stop();
    else if (++this.knocks > LAST_KNOCK) this.onSilence(new Error('A background worker does not answer any more.'));
    else this.port.postMessage({ id: KNOCK, name: '', args: [] } satisfies Call);
  }

  private stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    this.knocks = 0;
  }

  /** Nobody on the other side will answer any more. */
  fail(error: Error): void {
    this.stop();
    for (const { reject } of this.open.values()) reject(error);
    this.open.clear();
  }
}
