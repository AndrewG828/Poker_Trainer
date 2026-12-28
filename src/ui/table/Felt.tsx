import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import { tick } from '@/game/haptics';
import { sound } from '@/game/sound';
import type { AmountUnits } from '@/poker/format';
import { HERO } from '@/poker/rules';
import { SEAT_NAMES } from '@/poker/seatNames';
import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { cx, useElementSize, useLatest } from '@/ui/kit';
import { tableFormats } from './felt/amounts';
import { Bet } from './felt/Bet';
import { Board } from './felt/Board';
import { cuesOf } from './felt/cues';
import { DealerButton } from './felt/DealerButton';
import { HeroSeat } from './felt/HeroSeat';
import { layout, type RoundBox, type TableLayout } from './felt/layout';
import { evened, seatLook } from './felt/looks';
import { betMoves, buttonMove, potMoves, seatMoves, type Drawing } from './felt/moves';
import { heroParts, seatParts } from './felt/parts';
import { LastHand, Winnings } from './felt/Passing';
import { Pot, SidePots } from './felt/Pot';
import { callsHero, useScene, type Scene } from './felt/scene';
import { Seat } from './felt/Seat';
import { seatSummary, sentence } from './felt/speech';
import { textSizes, type TextSizes } from './felt/text';
import type { FeltProps } from './types';
import './felt/felt.css';

/** The table itself. It fills its parent and draws whatever view it is given, see `FeltProps`. */
export function Felt({ className, ...props }: FeltProps) {
  const [ref, { width, height }] = useElementSize<HTMLDivElement>();
  const [taps, setTaps] = useState(0);
  const onTap = ({ target }: MouseEvent) => {
    if (!(target as Element).closest('button')) setTaps((count) => count + 1);
  };
  return (
    <div ref={ref} className={cx('f-felt', className)} onClick={onTap}>
      {width > 0 && height > 0 && <Table {...props} width={width} height={height} taps={taps} />}
    </div>
  );
}

interface TableProps extends Omit<FeltProps, 'className'> {
  readonly width: number;
  readonly height: number;
  /** Counts the taps beside the seats. Each of them skips what is still moving. */
  readonly taps: number;
}

/** For seats without a bot, in old records for example. */
const NO_COLORS = ['#7586B3', '#274C65'] as const;

function Table({ view, bots, pace, replay = false, open = false, chances = null, onSeat, isCovered = false, width, height, taps }: TableProps) {
  const players = view.config.seats.length;
  const { bb, id } = view.config;
  const table = useMemo(() => layout(players, width, height), [players, width, height]);
  const parts = useMemo(() => table.seats.map((place) => seatParts(table, place)), [table]);
  const hero = useMemo(() => heroParts(table), [table]);

  const units = useStore(settings, (all) => all.units);
  const amounts = useMemo((): AmountUnits => ({ units, bb }), [units, bb]);
  const drawing = useMemo((): Drawing => ({ table, text: textSizes(table), formats: tableFormats(amounts) }), [table, amounts]);
  const { text, formats } = drawing;

  const scene = useScene(view, pace, `${width} ${height} ${units} ${taps}`);
  const { now, before, times } = scene;
  useFeedback(scene, table, !replay && callsHero(scene));

  // What a new board card does to the hands is only told once it has been turned over.
  const shares = useMemo(() => chances && evened(chances), [chances]);
  const options = { open, chances: useHeld(shares, times !== null) };
  const said = useMemo(() => sentence(scene, amounts), [scene.id, amounts]);

  const seats = useMemo(() => scene.now.seats.map(({ seat }) => seatMoves(scene, drawing, seat)), [scene, drawing]);
  const bets = useMemo(() => scene.now.seats.map(({ seat }) => betMoves(scene, drawing, seat)), [scene, drawing]);
  const pot = useMemo(() => potMoves(scene, drawing), [scene, drawing]);
  const button = useMemo(() => buttonMove(scene, drawing), [scene, drawing]);

  const latest = useLatest(onSeat);
  const pick = useCallback((seat: number) => latest.current?.(seat), [latest]);
  const chanceMs = countMs(scene.pace);

  const pots = (times && before?.config.id === id ? before : now).pots;
  return (
    <div className="f-table" data-mode={table.mode} style={{ ...tableStyle(table, scene), ...textStyle(text) }}>
      <div className="f-rail" style={round(table.rail)} />
      <div className="f-cloth" style={round(table.felt)} />
      {pots.length > 1 && <SidePots box={table.sidePots} pots={pots} formats={formats} />}
      <Board deal={id} cards={now.board} winningCards={now.winningCards} table={table} times={times} pace={scene.pace} />
      {(now.pot > 0 || pot) && <Pot box={table.pot} amount={now.pot} collected={now.collected} moves={pot} bb={bb} formats={formats} />}
      <DealerButton box={table.seats[now.config.button].button} motion={button} />
      {now.seats.map(({ seat, bet }) => (bet > 0 || bets[seat]) && <Bet key={seat} place={table.seats[seat]} amount={bet} moves={bets[seat]} bb={bb} formats={formats} />)}
      {now.seats.map(({ seat, name, position }) => {
        const look = seatLook(scene, seat, options);
        const shared = { ...look, text, formats, seat, deal: id, position: SEAT_NAMES[position].short, place: table.seats[seat], moves: seats[seat], chanceMs: look.figure === 'chance' ? chanceMs : 0, summary: seatSummary(scene, seat, amounts, options) };
        return seat === HERO ? (
          <HeroSeat key={seat} {...shared} parts={hero} />
        ) : (
          <Seat key={seat} {...shared} parts={parts[seat]} name={name} colors={bots[seat - 1]?.colors ?? NO_COLORS} onSeat={onSeat && pick} isCovered={isCovered} />
        );
      })}
      {times?.award && <Winnings scene={scene} drawing={drawing} />}
      {times?.deal && before && <LastHand before={before} open={open} scene={scene} drawing={drawing} />}
      <p className="sr-only" role="status">
        {said}
      </p>
    </div>
  );
}

const round = ({ x, y, w, h, radius }: RoundBox): CSSProperties => ({ left: x, top: y, width: w, height: h, borderRadius: radius });

/** Sizes and times for the style sheet. Without a pace everything there takes no time at all. */
function tableStyle({ area, zoom, seatScale }: TableLayout, { times, pace }: Scene): CSSProperties {
  return {
    left: area.x,
    width: area.w,
    height: area.h,
    transform: zoom < 1 ? `scale(${zoom})` : undefined,
    '--u': seatScale,
    '--soft': `${pace?.fold ?? 0}ms`,
    '--count-ms': `${countMs(pace)}ms`,
    '--lift-at': `${times?.lift?.at ?? 0}ms`,
    '--lift-ms': `${(pace && times?.lift?.ms) ?? 0}ms`,
  } as CSSProperties;
}

const countMs = (pace: Scene['pace']): number => (pace && !pace.still ? pace.equityCount : 0);

const textStyle = (text: TextSizes): CSSProperties => Object.fromEntries(Object.entries(text).map(([name, size]) => [`--${name}`, `${size}px`]));

/** The last value from before things started to move. */
function useHeld<T>(value: T, isMoving: boolean): T {
  const [held, setHeld] = useState(value);
  if (!isMoving && held !== value) setHeld(value);
  return isMoving ? held : value;
}

/** ms. The call to the player never drowns in the knock of a check, which moves nothing. */
const CALL_AFTER = 140;

/**
 * The sounds of a movement. As soon as everything lies still the player is called, if he has to decide: with a sound,
 * and with a tick under the finger. Each comes once. What is still to come when a movement is cut short is never heard,
 * but the call is.
 */
function useFeedback(scene: Scene, table: TableLayout, isCalling: boolean): void {
  /** The movement on screen, and how long it takes. */
  const moving = useRef<{ readonly id: number; readonly ms: number } | null>(null);
  useLayoutEffect(() => {
    const cues = cuesOf(scene, table);
    for (const { name, ...options } of cues) sound.play(name, options);
    return () => {
      if (cues.length > 0 && moving.current?.id === scene.id) sound.hush();
    };
  }, [scene.id, scene.isCut]);
  useLayoutEffect(() => {
    const last = moving.current;
    if (!scene.times && last?.id === scene.id && isCalling) {
      sound.play('turn', { delay: Math.max(0, CALL_AFTER - last.ms) });
      tick();
    }
    moving.current = scene.times && { id: scene.id, ms: scene.times.end };
  }, [scene]);
}
