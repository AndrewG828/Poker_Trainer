import { useEffect, useReducer } from 'react';
import { session } from '@/game/app';
import { useHapticTap } from '@/game/haptics';
import { sound } from '@/game/sound';
import type { AmountUnits } from '@/poker/format';
import type { Cents } from '@/poker/types';
import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { BackIcon, IconButton, SlidersIcon } from '@/ui/kit';
import { BetSizer } from './BetSizer';
import { ASK_MS, changed, respond, startingChoice, type Asking, type Change } from './decide';
import type { ActDock } from './dockModel';
import { DockButton, type DockButtonProps } from './DockButton';
import { useGuard, type Guard } from './guard';
import type { Command } from './keys';
import { betLabel, callLabel, foldLabel, potLine, presetLabel, type Label } from './labels';
import { keepFocus, usePress } from './press';
import { isAllIn } from './sizes';
import { useCommands } from './useCommands';

interface ActPanelProps {
  readonly dock: ActDock;
  readonly units: AmountUnits;
}

/** The player's turn: a size, and three buttons that never change their place. */
export function ActPanel({ dock, units }: ActPanelProps) {
  const { state, legal, price, sizes } = dock;
  const confirmBig = useStore(settings, (s) => s.confirmBig);
  const level = useStore(settings, (s) => s.level);
  const [choice, dispatch] = useReducer(changed, dock, startingChoice);
  const { asking, fine, to } = choice;
  const guard = useGuard();

  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => dispatch({ t: 'calm' }), ASK_MS[asking]);
    return () => clearTimeout(timer);
  }, [asking]);

  const change = (next: Change) => {
    // These put another button under the finger. Choosing a size does not, and must never slow anybody down.
    if (next.t === 'ask' || next.t === 'open' || next.t === 'close') guard.changed();
    dispatch(next);
  };
  const perform = (command: Command): boolean => {
    if (session.get().hand !== state) return false; // the hand has moved on while this panel fades out
    const response = respond(command, dock, choice, confirmBig);
    if (!response) return false;
    if ('play' in response) session.act(response.play);
    else change(response.change);
    return true;
  };
  useCommands((command, pressedAt) => {
    const isHarmless = command.do === 'preset' || command.do === 'size';
    return (isHarmless || command.do === 'confirm' || guard.lets(pressedAt)) && perform(command);
  });

  const bet = betLabel(dock, choice, units);
  /** While a question stands, a line on its button shows how long. */
  const timeFor = (about: Asking) => (asking === about ? ASK_MS[about] : undefined);
  return (
    <>
      <div className="dock-row">
        {!sizes || to === null || sizes.presets.length < 2 ? (
          <p className="dock-note">{potLine(dock, units)}</p>
        ) : fine ? (
          <BetSizer sizes={sizes} to={to} units={units} guard={guard} onSize={(size) => change({ t: 'resize', to: size })} onStep={(direction, big) => perform({ do: 'size', direction, big })} />
        ) : (
          <SizeRow sizes={sizes} to={to} units={units} guard={guard} onPick={(size) => change({ t: 'pick', to: size })} onOpen={() => change({ t: 'open' })} />
        )}
      </div>
      <div className="dock-row" data-main="">
        {fine ? (
          <DockButton size="lg" className="dock-1" icon={<BackIcon size={18} />} shortcut="Esc" guard={guard} onPress={() => perform({ do: 'back' })}>
            Back
          </DockButton>
        ) : (
          <MainButton
            place={1}
            variant="fold"
            label={foldLabel(dock, choice)}
            timer={timeFor('fold')}
            data-free={(legal.check !== null && asking !== 'fold') || undefined}
            shortcut="F"
            guard={guard}
            onPress={() => perform({ do: 'fold' })}
          />
        )}
        <MainButton
          place={2}
          variant={price?.allIn ? 'allin' : 'call'}
          label={callLabel(dock, choice, units, level)}
          timer={timeFor('call')}
          shortcut="C"
          guard={guard}
          onPress={() => perform({ do: 'call' })}
        />
        {bet && sizes && to !== null ? (
          <MainButton
            place={3}
            variant={isAllIn(sizes.facts, to) ? 'allin' : 'raise'}
            label={bet}
            timer={timeFor('bet')}
            shortcut="R"
            haptic="confirm"
            guard={guard}
            onPress={() => perform({ do: 'bet' })}
          />
        ) : (
          <p className="dock-3 dock-none">No raise</p>
        )}
      </div>
    </>
  );
}

interface MainButtonProps extends Omit<DockButtonProps, 'children' | 'amount' | 'detail' | 'size'> {
  readonly place: 1 | 2 | 3;
  readonly label: Label;
}

function MainButton({ place, label: { words, amount, detail }, ...rest }: MainButtonProps) {
  return (
    <DockButton size="lg" className={`dock-${place}`} amount={amount} detail={detail} {...rest}>
      {words}
    </DockButton>
  );
}

interface SizeRowProps {
  readonly sizes: NonNullable<ActDock['sizes']>;
  readonly to: Cents;
  readonly units: AmountUnits;
  readonly guard: Guard;
  readonly onPick: (to: Cents) => void;
  readonly onOpen: () => void;
}

function SizeRow({ sizes, to, units, guard, onPick, onOpen }: SizeRowProps) {
  const open = usePress((pressedAt) => guard.lets(pressedAt) && onOpen());
  const haptic = useHapticTap();
  return (
    <>
      {sizes.presets.map((preset, i) => {
        const { words, detail } = presetLabel(preset, units);
        const isSelected = preset.to === to;
        return (
          <DockButton
            key={preset.to}
            className="dock-size"
            variant={isSelected ? 'primary' : 'tonal'}
            aria-pressed={isSelected}
            detail={detail}
            shortcut={preset.kind === 'all-in' ? 'A' : String(i + 1)}
            guard={guard}
            eager
            onPress={() => {
              sound.play('tick');
              onPick(preset.to);
            }}
          >
            {words}
          </DockButton>
        );
      })}
      <IconButton surface="fill" label="Set the exact size" className="dock-round" ref={haptic} onMouseDown={keepFocus} {...open}>
        <SlidersIcon />
      </IconButton>
    </>
  );
}
