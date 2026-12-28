import { useEffect, useRef, useState } from 'react';
import type { ChartIndex, ChartNode } from '@/brain/types';
import { className } from '@/poker/cards';
import { formatPercent } from '@/poker/format';
import { SEAT_NAMES } from '@/poker/seatNames';
import { RangeGrid } from '@/ui/charts';
import { Segmented, useMediaQuery, useWide } from '@/ui/kit';
import type { Place, Setup } from './address';
import { type Book, reaches, seek } from './book';
import { HandCard, RangeCard } from './HandCard';
import { NEARLY_ALL } from './hands';
import { lastOf, stepsOf } from './line';
import { lookOf, percentsOf } from './look';
import { examplesFor, moveTo, type Question, questionOf } from './questions';
import { SetupPicker } from './SetupPicker';
import { Strip } from './Strip';
import type { Address } from './useAddress';
import { useLookahead, useTrail } from './useTrail';
import { evText, habitsOf, situation } from './words';

const QUESTIONS: readonly { readonly value: Question; readonly short: string; readonly long: string }[] = [
  { value: 'first', short: 'First in', long: 'Who opens what' },
  { value: 'raise', short: 'Vs raise', long: 'Against a raise' },
  { value: 'reraise', short: 'Vs re-raise', long: 'Against a re-raise' },
];

/** Room for whole words. */
const BROAD = '(min-width: 1000px)';
/** One column: a phone, or a tablet held upright. The numbers of a chosen hand stand in the strip then. */
const STACKED = '(max-width: 759px), (max-width: 999px) and (max-aspect-ratio: 7/9)';
/** Letters that go on one line of a phone. Two halves that need more flow into each other, or they would take three lines. */
const ONE_LINE = 40;
/** A mouse can hit small rows, so every seat can list all it could do. */
const ROOMY = '(min-width: 1000px) and (min-height: 600px) and (hover: hover) and (pointer: fine)';

interface ChartsProps {
  readonly book: Book;
  readonly index: ChartIndex;
  readonly place: Place;
  readonly go: Address['go'];
}

export function Charts({ book, index, place, go }: ChartsProps) {
  const isWide = useWide();
  const isRoomy = useMediaQuery(ROOMY);
  const isBroad = useMediaQuery(BROAD);
  const isStacked = useMediaQuery(STACKED);
  const [hand, setHand] = useHand(place, go);
  const travel = useTravel(go);
  const setup: Setup = { players: place.players, depth: place.depth };
  const { trail, isCurrent } = useTrail(book, setup, place.line);
  useLookahead(book, setup, trail);

  const end = trail && isCurrent ? lastOf(trail).line : place.line;
  useEffect(() => {
    // An old or mistyped link: go on from where the charts end.
    if (end !== place.line) go({ line: end }, { replace: true });
  }, [end, place.line, go]);

  if (!trail) return null;
  const node = lastOf(trail);
  const { range } = lookOf(node);
  const [past, seat] = situation(stepsOf(trail), node.position ?? 'BB');

  const ask = async (question: Question) => {
    for (const pattern of examplesFor(question, setup, node.line)) {
      const found = await seek(book, setup, pattern);
      if (reaches(found, pattern)) return { line: lastOf(found).line, hand };
    }
    return null;
  };
  const move = async (next: Setup) => {
    const found = await seek(book, next, moveTo(next.players, setup, node.line));
    return { ...next, line: lastOf(found).line, hand };
  };

  return (
    <div className="r-charts">
      <div className="r-tools">
        <SetupPicker index={index} setup={setup} onChange={(next) => void travel(move(next))} spoken={`${setup.players} players, ${setup.depth} big blinds`}>
          {isBroad ? `${setup.players} players, ${setup.depth} bb` : `${setup.players} · ${setup.depth} bb`}
        </SetupPicker>
        <Segmented<Question | 'other'>
          className="r-questions"
          size="sm"
          label="Common questions"
          options={QUESTIONS.map(({ value, short, long }) => ({ value, label: isBroad ? long : short, ariaLabel: long }))}
          value={questionOf(node.line) ?? 'other'}
          onChange={(question) => question !== 'other' && void travel(ask(question))}
        />
      </div>
      <div className="r-said" role="status">
        <h2 data-long={past.length > ONE_LINE || undefined}>
          <span>{past},</span> <span>{seat}</span>
        </h2>
        {isWide && <p>{habitsOf(range.source.map((i) => node.actions[i]), range.shares)}</p>}
      </div>
      <Strip book={book} setup={setup} trail={trail} isRoomy={isRoomy} hand={isStacked ? hand : null} onHand={setHand} onLine={(line) => void travel({ line, hand })} />
      <div className="r-grid">
        <RangeGrid actions={range.actions} reach={range.reach} freq={range.freq} label={`What to do ${SEAT_NAMES[node.position ?? 'BB'].at}`} selected={hand} onSelect={setHand} readout={(cell) => <Readout node={node} hand={cell} />} />
      </div>
      <div className="r-side">
        {hand !== null && <HandCard trail={trail} hand={hand} onClose={() => setHand(null)} />}
        {(hand === null || isStacked) && <RangeCard node={node} inWords={!isWide} withHint={hand === null} />}
      </div>
    </div>
  );
}

/** The magnified numbers above the finger. */
function Readout({ node, hand }: { readonly node: ChartNode; readonly hand: number }) {
  const { range } = lookOf(node);
  const reach = node.reach[hand];
  const percents = percentsOf(node, hand);
  return (
    <div className="ch-readout">
      <div className="ch-readout-head">
        <strong>{className(hand)}</strong>
        {reach >= NEARLY_ALL ? <span className="r-readout-unit">EV in bb</span> : <span>{reach > 0 ? `${formatPercent(reach)} here` : 'Never gets here'}</span>}
      </div>
      {reach > 0 &&
        range.source.map((action, i) => (
          <div key={action} className="ch-readout-row r-readout-row">
            <i style={{ background: lookOf(node).actions[action].gridColor }} />
            <span>{range.actions[i].label}</span>
            <b>{percents[action]}</b>
            <em>{evText(node.ev[action][hand])}</em>
          </div>
        ))}
    </div>
  );
}

type Destination = Partial<Place> | null;

/** Goes where a search leads. A slow one never undoes what was wanted after it, not even after a visit elsewhere. */
function useTravel(go: Address['go']): (to: Destination | Promise<Destination>) => Promise<void> {
  const wish = useRef(0);
  useEffect(
    () => () => {
      wish.current++;
    },
    [],
  );
  return async (to) => {
    const mine = ++wish.current;
    const place = await to;
    if (place && mine === wish.current) go(place);
  };
}

/** Long enough that a finger on its way over the grid does not write the address a hundred times. */
const SETTLED_MS = 400;

/** The chosen hand. It follows the finger at once, the address follows when the finger has come to rest. */
function useHand(place: Place, go: Address['go']): readonly [number | null, (hand: number | null) => void] {
  const [held, setHeld] = useState<{ readonly hand: number | null; readonly from: Place } | null>(null);
  // The address has caught up, or somebody went to another chart.
  if (held && held.from !== place) setHeld(null);
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => go({ hand: held.hand }, { replace: true }), SETTLED_MS);
    return () => clearTimeout(timer);
  }, [held, go]);
  return [held ? held.hand : place.hand, (hand) => setHeld({ hand, from: place })];
}
