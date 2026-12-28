/**
 * The new view is on screen at once. For a while the scene also knows what was
 * there before and when what moves, so that every part can play its way from
 * there to where it is now. Whatever comes in between (the next view, a tap, a turn
 * of the phone) puts everything at rest immediately: nothing can get stuck half way.
 */
import { useLayoutEffect, useState } from 'react';
import type { Pace } from '@/game/pacing';
import { timeline, type Timeline } from '@/game/timeline';
import { HERO } from '@/poker/rules';
import type { TableView } from '@/poker/types';
import { shareOfPot } from './looks';

export interface Scene {
  /** Counts the views. */
  readonly id: number;
  readonly now: TableView;
  /** What was on screen before. Null on a new table. */
  readonly before: TableView | null;
  /** Null as soon as everything is at rest. */
  readonly times: Timeline | null;
  /** Everything was put at rest before it got there by itself. */
  readonly isCut: boolean;
  /** Of the movement that led here, or null when there was none. */
  readonly pace: Pace | null;
  /** By seat: the size of its bet as a share of the pot, at the moment it was made. Later the view no longer tells. */
  readonly shares: readonly number[];
}

/** Views are plain data. */
function isSame(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => isSame(a[key as keyof typeof a], b[key as keyof typeof b]));
}

/** `next`, built from the parts of `old` that did not change, so that components which show them can skip the render. */
function withOldParts(old: TableView, next: TableView): TableView {
  const board = isSame(old.board, next.board) ? old.board : next.board;
  const winningCards = isSame(old.winningCards, next.winningCards) ? old.winningCards : next.winningCards;
  const pots = isSame(old.pots, next.pots) ? old.pots : next.pots;
  return { ...next, board, winningCards, pots };
}

export function firstScene(view: TableView, pace: Pace | null): Scene {
  return { id: 0, now: view, before: null, times: pace && timeline(null, view, pace), isCut: false, pace, shares: view.seats.map(({ seat }) => shareOfPot(view, seat)) };
}

/** The scene after `scene`, or the same one when `view` shows nothing new. */
export function nextScene(scene: Scene, view: TableView, pace: Pace | null): Scene {
  if (isSame(scene.now, view)) return pace ? scene : atRest(scene, true);
  const isSameTable = scene.now.config.seats.length === view.config.seats.length;
  const before = isSameTable ? scene.now : null;
  const now = before ? withOldParts(before, view) : view;
  const isSameBet = (seat: number): boolean =>
    before?.config.id === now.config.id && before.street === now.street && isSame(before.seats[seat].last, now.seats[seat].last);
  const shares = now.seats.map(({ seat }) => (isSameBet(seat) ? scene.shares[seat] : shareOfPot(now, seat)));
  return { id: scene.id + 1, now, before, times: pace && timeline(before, now, pace), isCut: false, pace, shares };
}

/** The player has to decide now. Not when somebody goes back in a hand. */
export const callsHero = ({ now, before }: Pick<Scene, 'now' | 'before'>): boolean => now.toAct === HERO && (before?.config.id !== now.config.id || before.cursor < now.cursor);

export const atRest = (scene: Scene, isCut: boolean): Scene => (scene.times ? { ...scene, times: null, isCut } : scene);

/** `cut`: when this changes, everything is put at rest at once. It stands for the size of the table, the way amounts are written, and taps. */
export function useScene(view: TableView, pace: Pace | null, cut: string): Scene {
  const [state, setState] = useState(() => ({ scene: firstScene(view, pace), cut }));
  let scene = nextScene(state.scene, view, pace);
  if (scene === state.scene && cut !== state.cut) scene = atRest(scene, true);
  if (scene !== state.scene || cut !== state.cut) setState({ scene, cut });

  useLayoutEffect(() => {
    if (!scene.times) return;
    const timer = setTimeout(() => setState((last) => ({ ...last, scene: atRest(last.scene, false) })), scene.times.end);
    return () => clearTimeout(timer);
  }, [scene]);

  return scene;
}
