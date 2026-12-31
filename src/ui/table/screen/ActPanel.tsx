import { useEffect, useReducer, useState } from 'react';
import { useHapticTap } from '@/game/haptics';
import { sound } from '@/game/sound';
import type { AmountUnits } from '@/poker/format';
import type { Cents } from '@/poker/types';
import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { BackIcon, IconButton, SlidersIcon } from '@/ui/kit';
import { useSession } from '../session';
import { BetSizer } from './BetSizer';
import { askMs, changed, respond, startingChoice, type Asking, type Change } from './decide';
import type { ActDock } from './dockModel';
import { DockButton, type DockButtonProps } from './DockButton';
import { useGuard, type Guard } from './guard';
import type { Command } from './keys';
import { betLabel, callLabel, foldLabel, potLine, presetLabel, spokenQuestion, type Label } from './labels';
import { MainRow } from './MainRow';
import { keepFocus, usePress, type PressedBy } from './press';
import { isAllIn } from './sizes';
import { useCommands } from './useCommands';
import { bringFocusToDock } from './useKeptFocus';

interface ActPanelProps {
  readonly dock: ActDock;
  readonly units: AmountUnits;
}

/** The player's turn: a size, and three buttons that never change their place. */
export function ActPanel({ dock, units }: ActPanelProps) {
  const { state, legal, price, sizes } = dock;
  const session = useSession();
  const confirmBig = useStore(settings, (s) => s.confirmBig);
  const level = useStore(settings, (s) => s.level);
  const [choice, dispatch] = useReducer(changed, dock, startingChoice);
  const { asking, fine, to } = choice;
  const [pressedBy, setPressedBy] = useState<PressedBy>('pointer');
  const answerMs = asking ? askMs(asking, pressedBy) : null;
  const guard = useGuard();

  useEffect(() => {
    if (answerMs === null) return;
    const timer = setTimeout(() => dispatch({ t: 'calm' }), answerMs);
    return () => clearTimeout(timer);
  }, [asking, answerMs]);

  const change = (next: Change) => {
    // These put another button under the finger. Choosing a size does not, and must never slow anybody down.
    if (next.t === 'ask' || next.t === 'open' || next.t === 'close') guard.changed();
    dispatch(next);
  };
  const perform = (command: Command, by: PressedBy): boolean => {
    if (session.get().hand !== state) return false; // the hand has moved on while this panel fades out
    const response = respond(command, dock, choice, confirmBig);
    if (!response) return false;
    if ('play' in response) session.act(response.play);
    else change(response.change);
    if (by === 'key' && 'change' in response && response.change.t === 'ask') bringFocusToDock();
    setPressedBy(by);
    return true;
  };
  useCommands((command, pressedAt) => {
    const isHarmless = command.do === 'preset' || command.do === 'size';
    return (isHarmless || command.do === 'confirm' || guard.lets(pressedAt)) && perform(command, 'key');
  });

  const bet = betLabel(dock, choice, units);
  /** While a question stands, a line on its button shows how long. */
  const timeFor = (about: Asking) => (asking === about ? (answerMs ?? undefined) : undefined);
  return (
    <>
      <div className="dock-row">
        {!sizes || to === null || sizes.presets.length < 2 ? (
          <p className="dock-note">{potLine(dock, units)}</p>
        ) : fine ? (
          <BetSizer
            sizes={sizes}
            to={to}
            units={units}
            guard={guard}
            takesFocus={pressedBy === 'key'}
            onSize={(size) => change({ t: 'resize', to: size })}
            onStep={(direction, big) => perform({ do: 'size', direction, big }, 'pointer')}
          />
        ) : (
          <SizeRow
            sizes={sizes}
            to={to}
            units={units}
            guard={guard}
            onPick={(size) => change({ t: 'pick', to: size })}
            onOpen={(by) => {
              setPressedBy(by);
              change({ t: 'open' });
            }}
          />
        )}
      </div>
      <MainRow label="Your move">
        {fine ? (
          <DockButton size="lg" className="dock-1" icon={<BackIcon size={18} />} shortcut="Esc" guard={guard} onPress={(by) => perform({ do: 'back' }, by)}>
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
            onPress={(by) => perform({ do: 'fold' }, by)}
          />
        )}
        <MainButton
          place={2}
          variant={price?.allIn ? 'allin' : 'call'}
          label={callLabel(dock, choice, units, level)}
          timer={timeFor('call')}
          shortcut="C"
          guard={guard}
          onPress={(by) => perform({ do: 'call' }, by)}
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
            onPress={(by) => perform({ do: 'bet' }, by)}
          />
        ) : (
          <p className="dock-3 dock-none">No raise</p>
        )}
      </MainRow>
      <p className="sr-only" role="status">
        {spokenQuestion(dock, choice, units)}
      </p>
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
  readonly onOpen: (by: PressedBy) => void;
}

function SizeRow({ sizes, to, units, guard, onPick, onOpen }: SizeRowProps) {
  const open = usePress((pressedAt, by) => guard.lets(pressedAt) && onOpen(by));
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
