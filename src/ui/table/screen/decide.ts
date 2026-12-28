/**
 * The rules of the buttons: what a press or a key does while the player has to
 * act. Sizes are only chosen here. What costs money goes through `play`, and what
 * would be a bad surprise has to be pressed twice.
 */
import type { Action, Cents } from '@/poker/types';
import type { ActDock } from './dockModel';
import type { Command } from './keys';
import type { PressedBy } from './press';
import { isBig, stepSize, usualSize } from './sizes';

/** An action that was pressed once and waits for the second press. */
export type Asking = 'fold' | 'call' | 'bet';

/** How long the question stands, in ms. Whoever pressed a key may have to listen to it first. */
export const askMs = (about: Asking, by: PressedBy): number => (by === 'key' ? 10_000 : about === 'fold' ? 2000 : 2500);

/** What the player has picked so far in one decision. */
export interface Choice {
  /** Total of the bet or raise. Null when none is possible. */
  readonly to: Cents | null;
  /** The slider is open. */
  readonly fine: boolean;
  /** The size to go back to when the slider closes. */
  readonly before: Cents | null;
  readonly asking: Asking | null;
  /** The size to go back to when the question gets no answer. */
  readonly unasked: Cents | null;
  /** The size was chosen by the player, not by us. */
  readonly own: boolean;
}

export const startingChoice = ({ sizes, state }: ActDock): Choice => ({
  to: sizes && usualSize(sizes.presets, state),
  fine: false,
  before: null,
  asking: null,
  unasked: null,
  own: false,
});

export type Change =
  | { readonly t: 'pick'; readonly to: Cents }
  /** By slider, stepper or arrow key. */
  | { readonly t: 'resize'; readonly to: Cents }
  | { readonly t: 'open' | 'close' | 'calm' }
  | { readonly t: 'ask'; readonly about: Asking; readonly to?: Cents };

/** The size without the question that stands: A asks about everything, and nobody has chosen that yet. */
const chosenSize = ({ asking, to, unasked }: Choice): Cents | null => (asking ? unasked : to);

export function changed(choice: Choice, change: Change): Choice {
  switch (change.t) {
    case 'pick':
      return { ...choice, to: change.to, asking: null, own: true };
    case 'resize':
      return { ...choice, to: change.to, fine: true, before: choice.fine ? choice.before : chosenSize(choice), asking: null, own: true };
    case 'open':
      return { ...choice, fine: true, to: chosenSize(choice), before: chosenSize(choice), asking: null };
    case 'close':
      return { ...choice, fine: false, to: choice.before, asking: null };
    case 'ask':
      return { ...choice, to: change.to ?? chosenSize(choice), asking: change.about, unasked: chosenSize(choice) };
    case 'calm':
      return { ...choice, to: chosenSize(choice), asking: null };
  }
}

export type Response = { readonly play: Action } | { readonly change: Change };

/** Null: the press means nothing here. */
export function respond(command: Command, dock: ActDock, choice: Choice, confirmBig: boolean): Response | null {
  const { legal, price, sizes, state } = dock;
  const { asking, fine, own, to } = choice;
  const ask = (about: Asking, amount?: Cents): Response => ({ change: { t: 'ask', about, to: amount } });
  const again = (next: Command['do']): Response | null => respond({ do: next } as Command, dock, choice, confirmBig);

  switch (command.do) {
    case 'fold':
      // Giving up a hand that costs nothing is never right, so it is nearly always a slip.
      if (!legal.fold) return null;
      return legal.check && asking !== 'fold' ? ask('fold') : { play: legal.fold };
    case 'call':
      if (legal.check) return { play: legal.check };
      if (!legal.call) return null;
      return price?.allIn && confirmBig && asking !== 'call' ? ask('call') : { play: legal.call };
    case 'bet':
      if (!legal.raise || !sizes || to === null) return null;
      return isBig(sizes.facts, to) && confirmBig && asking !== 'bet' ? ask('bet') : { play: { kind: legal.raise.kind, to } };
    case 'all-in':
      // One key must never be enough, whatever the settings say.
      if (sizes) return asking === 'bet' && to === sizes.facts.max ? again('bet') : ask('bet', sizes.facts.max);
      if (price?.allIn) return asking === 'call' ? again('call') : ask('call');
      return null;
    case 'confirm':
      if (asking) return again(asking);
      return own || fine ? again('bet') : null;
    case 'back':
      if (asking) return { change: { t: 'calm' } };
      return fine ? { change: { t: 'close' } } : null;
    case 'preset': {
      const preset = sizes?.presets[command.index];
      return preset ? { change: { t: 'pick', to: preset.to } } : null;
    }
    case 'size':
      if (!sizes || to === null || sizes.presets.length < 2) return null; // all-in is the only size there is
      return { change: { t: 'resize', to: stepSize(sizes.facts, to, command.direction, command.big, state.config.bb) } };
    default:
      return null;
  }
}
