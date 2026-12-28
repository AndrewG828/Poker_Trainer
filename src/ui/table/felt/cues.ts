/** What is heard at which moment of a movement, in step with what is seen. */
import type { SoundName } from '@/game/sound';
import { HERO } from '@/poker/rules';
import type { TableView } from '@/poker/types';
import { isStep } from '@/poker/view';
import type { TableLayout } from './layout';
import { lastAction } from './looks';
import { middleOf } from './motion';
import type { Scene } from './scene';

export interface Cue {
  readonly name: SoundName;
  /** ms after the view has changed. */
  readonly delay: number;
  /** −1 left, 1 right. */
  readonly pan: number;
  readonly gain: number;
}

/** Chips are heard when the first of them land, a little before they lie still. */
const LANDING = 0.6;

export function cuesOf({ now, before, times, pace }: Scene, table: TableLayout): readonly Cue[] {
  if (!times || !pace) return [];
  const cues: Cue[] = [];
  const middle = table.area.w / 2;
  const pan = (seat: number): number => (middleOf(table.seats[seat].pod).x - middle) / middle;
  const add = (name: SoundName, delay: number, at = 0, gain = 1) => cues.push({ name, delay: Math.round(delay), pan: at, gain });
  const same = before?.config.id === now.config.id ? before : null;
  const isNext = same !== null && isStep(same, now);
  /** The first seat for which something is different now. */
  const seatThat = (changed: (is: TableView['seats'][number], was: TableView['seats'][number]) => boolean): number =>
    same ? now.seats.findIndex((is, seat) => changed(is, same.seats[seat])) : -1;

  if (times.deal) {
    times.deal.forEach((stages, seat) => stages.forEach(({ at }) => add('deal', at, pan(seat), seat === HERO ? 1 : 0.7)));
    if (times.chips) add('chips', times.chips.at + times.chips.ms * LANDING, 0, 0.6);
  } else if (times.chips) {
    const seat = seatThat((is, was) => is.stack !== was.stack);
    const isAllIn = seat >= 0 && now.seats[seat].allIn;
    add(isAllIn ? 'allIn' : 'chips', times.chips.at + times.chips.ms * LANDING, pan(Math.max(0, seat)));
  }
  if (times.look) add('flip', times.look.at + times.look.ms * 0.3);
  if (times.fold) add('fold', times.fold.at, pan(seatThat((is, was) => is.folded && !was.folded)));
  if (times.collect) add('pot', times.collect.at + times.collect.ms * 0.35);
  if (times.slide) add('deal', times.slide.at);
  times.flips.forEach(({ at, ms }, i) => add('flip', at + ms * 0.3, times.flips.length > 1 ? (i - 1) * 0.2 : 0));
  if (times.reveal) add('flip', times.reveal.at + times.reveal.ms * 0.3, pan(Math.max(0, seatThat((is, was) => !was.hole && is.hole !== null))));
  if (times.award) {
    const isHeros = same !== null && now.seats[HERO].won > same.seats[HERO].won;
    const winner = seatThat((is, was) => is.won > was.won);
    add(isHeros ? 'win' : 'pot', times.award.at, isHeros ? 0 : pan(Math.max(0, winner)));
    add('chips', times.award.at + times.award.ms * LANDING, pan(isHeros ? HERO : Math.max(0, winner)), 0.7);
  }

  const checked = seatThat((is, was) => lastAction(is) === 'check' && lastAction(was) !== 'check');
  if (isNext && checked >= 0) add('check', 0, pan(checked));
  return cues;
}
