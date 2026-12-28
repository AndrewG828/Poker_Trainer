import { describe, expect, it } from 'vitest';
import { playHand } from '@/poker/testing';
import { changed, respond, startingChoice, type Choice, type Response } from './decide';
import { dockFor, type ActDock } from './dockModel';
import type { Command } from './keys';
import { sessionWith } from './testing';

const THREE = [20_000, 20_000, 20_000]; // blinds 100/200, the player acts last after the flop
const at = (line: string, stacks: readonly number[] = THREE) => dockFor(sessionWith(playHand(stacks, line))) as ActDock;

const FREE = at('c c x | x x'); // 600 in the middle
const FACING = at('c c x | 600 f');
const FACING_ALL_IN = at('c x | a', [20_000, 20_000]);

/** Presses one button or key after the other. The last entry is what the last press led to. */
function press(dock: ActDock, commands: readonly (Command['do'] | Command)[], confirmBig = true) {
  let choice: Choice = startingChoice(dock);
  let response: Response | null = null;
  for (const command of commands) {
    response = respond(typeof command === 'string' ? ({ do: command } as Command) : command, dock, choice, confirmBig);
    if (response && 'change' in response) choice = changed(choice, response.change);
  }
  return { choice, played: response && 'play' in response ? response.play : null };
}

describe('the three buttons', () => {
  it('fold, call and raise right away when that is an ordinary thing to do', () => {
    expect(press(FACING, ['fold']).played).toEqual({ kind: 'fold', to: 0 });
    expect(press(FACING, ['call']).played).toEqual({ kind: 'call', to: 600 });
    expect(press(FREE, ['call']).played).toEqual({ kind: 'check', to: 0 });
    expect(press(FREE, ['bet']).played).toEqual({ kind: 'bet', to: 460 }); // three quarters of the pot
  });

  it('ask before giving up a hand that costs nothing', () => {
    const once = press(FREE, ['fold']);
    expect(once.played).toBeNull();
    expect(once.choice.asking).toBe('fold');
    expect(press(FREE, ['fold', 'fold']).played?.kind).toBe('fold');
    // The settings cannot turn this one off: it is a slip, not a matter of taste.
    expect(press(FREE, ['fold'], false).played).toBeNull();
  });

  it('ask before all chips go in, or more than twice the pot', () => {
    const allIn: Command = { do: 'preset', index: 5 };
    expect(press(FREE, [allIn, 'bet']).choice.asking).toBe('bet');
    expect(press(FREE, [allIn, 'bet', 'bet']).played).toEqual({ kind: 'bet', to: 19_800 });
    expect(press(FREE, [allIn, 'bet'], false).played).toEqual({ kind: 'bet', to: 19_800 });
    expect(press(FACING_ALL_IN, ['call']).choice.asking).toBe('call');
    expect(press(FACING_ALL_IN, ['call', 'call']).played?.kind).toBe('call');

    const overbet: Command = { do: 'size', direction: 1, big: true }; // 460 + 1000, then the same again
    expect(press(FREE, [{ do: 'preset', index: 3 }, 'bet']).played).toEqual({ kind: 'bet', to: 600 });
    expect(press(FREE, [overbet, 'bet']).choice.asking).toBe('bet');
  });

  it('forget the question when something else is pressed', () => {
    const other = press(FREE, ['fold', { do: 'preset', index: 0 }]);
    expect(other.choice.asking).toBeNull();
    expect(press(FREE, ['fold', { do: 'preset', index: 0 }, 'fold']).played).toBeNull();
    expect(press(FREE, ['fold', 'call']).played?.kind).toBe('check');
  });
});

describe('keys', () => {
  it('A chooses everything and asks, whatever the settings say; Enter or R goes through with it', () => {
    const once = press(FREE, ['all-in'], false);
    expect(once.played).toBeNull();
    expect(once.choice).toMatchObject({ to: 19_800, asking: 'bet' });
    for (const second of ['confirm', 'bet', 'all-in'] as const) expect(press(FREE, ['all-in', second], false).played).toEqual({ kind: 'bet', to: 19_800 });
    expect(press(FACING_ALL_IN, ['all-in', 'confirm']).played?.kind).toBe('call');
    expect(press(FACING, ['all-in', 'back']).choice.asking).toBeNull();
  });

  it('A changes no size until everything is in: without an answer the next R bets what was chosen before', () => {
    expect(press(FREE, ['all-in', 'back', 'bet'], false).played).toEqual({ kind: 'bet', to: 460 });
    expect(press(FREE, [{ do: 'preset', index: 1 }, 'all-in', 'back', 'bet'], false).played).toEqual({ kind: 'bet', to: 300 });
    // First the question about the fold, then the one about everything.
    expect(press(FREE, ['fold', 'all-in', 'back']).choice.to).toBe(460);
    expect(press(FREE, ['all-in', 'fold']).choice).toMatchObject({ to: 460, asking: 'fold' });
    expect(press(FREE, ['all-in', 'fold', 'back']).choice.to).toBe(460);
    // Everything was chosen here, so it stays.
    expect(press(FREE, [{ do: 'preset', index: 5 }, 'bet', 'back']).choice.to).toBe(19_800);
    expect(press(FREE, ['all-in', { do: 'size', direction: -1, big: true }, 'back']).choice.to).toBe(460);
  });

  it('Enter does nothing before something was chosen', () => {
    expect(press(FREE, ['confirm']).played).toBeNull();
    expect(press(FREE, [{ do: 'preset', index: 1 }, 'confirm']).played).toEqual({ kind: 'bet', to: 300 });
  });

  it('digits without a size and keys for later mean nothing', () => {
    expect(respond({ do: 'preset', index: 4 }, FACING_ALL_IN, startingChoice(FACING_ALL_IN), true)).toBeNull();
    expect(respond({ do: 'next' }, FREE, startingChoice(FREE), true)).toBeNull();
    expect(respond({ do: 'bet' }, FACING_ALL_IN, startingChoice(FACING_ALL_IN), true)).toBeNull();
  });
});

describe('the exact size', () => {
  const up: Command = { do: 'size', direction: 1, big: false };

  it('opens with the first step, and Back returns to the size from before', () => {
    const stepped = press(FREE, [{ do: 'preset', index: 1 }, up, up]).choice;
    expect(stepped).toMatchObject({ fine: true, to: 500, before: 300 });
    expect(press(FREE, [{ do: 'preset', index: 1 }, up, up, 'back']).choice).toMatchObject({ fine: false, to: 300 });
  });

  it('does not exist when all-in is the only raise there is', () => {
    const short = at('', [350, 20_000, 20_000]);
    expect(short.sizes?.presets.map(({ label }) => label)).toEqual(['All-in']);
    expect(respond(up, short, startingChoice(short), true)).toBeNull();
    expect(press(short, ['bet', 'bet']).played).toEqual({ kind: 'raise', to: 350 });
  });

  it('needs one Back for the question and one for the slider', () => {
    const asked = press(FREE, ['all-in', 'back']);
    expect(asked.choice).toMatchObject({ asking: null, to: 460 });
    expect(press(FREE, ['back']).choice).toEqual(startingChoice(FREE));
  });
});
