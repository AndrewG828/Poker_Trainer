import { afterEach, describe, expect, it, vi } from 'vitest';
import { Remote, serve, type Port } from './remote';

class Calculator {
  add(a: number, b: number): number {
    return a + b;
  }

  async count(to: number, onNumber: (n: number, isLast: boolean) => void): Promise<string> {
    for (let n = 1; n <= to; n++) onNumber(n, n === to);
    return 'done';
  }

  fail(): never {
    throw new Error('out of paper');
  }

  async failLater(): Promise<never> {
    throw 'just a string';
  }
}

describe('Remote', () => {
  const ports: MessagePort[] = [];
  afterEach(() => ports.splice(0).forEach((port) => port.close()));

  function connect(): Remote<Calculator> {
    const { port1, port2 } = new MessageChannel();
    ports.push(port1, port2);
    serve(port1, new Calculator());
    return new Remote<Calculator>(port2);
  }

  it('calls methods on the other side', async () => {
    const calculator = connect();
    expect(await Promise.all([calculator.call('add', [1, 2]), calculator.call('add', [3, 4])])).toEqual([3, 7]);
  });

  it('passes parts on before the result', async () => {
    const parts: unknown[] = [];
    const result = await connect().call('count', [3], (n: number, isLast: boolean) => parts.push([n, isLast]));
    expect(parts).toEqual([[1, false], [2, false], [3, true]]);
    expect(result).toBe('done');
  });

  it('brings errors back', async () => {
    const calculator = connect();
    await expect(calculator.call('fail', [])).rejects.toThrow('out of paper');
    await expect(calculator.call('failLater', [])).rejects.toThrow('just a string');
    expect(await calculator.call('add', [1, 1])).toBe(2);
  });

  it('notices when nobody answers any more, but gives a slow one its time', async () => {
    vi.useFakeTimers();
    try {
      const sent: { id: number }[] = [];
      const port: Port = { postMessage: (message) => sent.push(message as { id: number }), onmessage: null };
      const calculator = new Remote<Calculator>(port);
      let end = '';
      calculator.call('add', [1, 2]).then((sum) => (end = String(sum)), (error: Error) => (end = error.message));
      const hear = (data: unknown): void => port.onmessage?.({ data } as MessageEvent);
      await vi.advanceTimersByTimeAsync(14_000);
      expect(sent.slice(1).every(({ id }) => id === 0)).toBe(true);
      hear({ id: 0, kind: 'done', value: null });
      await vi.advanceTimersByTimeAsync(14_000);
      expect(end).toBe('');
      await vi.advanceTimersByTimeAsync(5_000);
      expect(end).toBe('A background worker does not answer any more.');
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('answers a knock while it is busy and leaves nothing running afterwards', async () => {
    const heard: unknown[] = [];
    const port: Port = { postMessage: (message) => heard.push(message), onmessage: null };
    serve(port, { wait: () => new Promise(() => {}) });
    port.onmessage?.({ data: { id: 1, name: 'wait', args: [] } } as MessageEvent);
    port.onmessage?.({ data: { id: 0, name: '', args: [] } } as MessageEvent);
    expect(heard).toEqual([{ id: 0, kind: 'done', value: null }]);
  });

  it('gives up on everything that is open when the other side is gone', async () => {
    const { port1, port2 } = new MessageChannel();
    ports.push(port1, port2);
    const calculator = new Remote<Calculator>(port2);
    const answer = calculator.call('add', [1, 2]);
    calculator.fail(new Error('gone'));
    await expect(answer).rejects.toThrow('gone');
  });
});
