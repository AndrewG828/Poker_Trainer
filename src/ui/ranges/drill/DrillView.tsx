import { useEffect, useState } from 'react';
import type { ChartIndex } from '@/brain/types';
import { handName } from '@/coach/words';
import { className } from '@/poker/cards';
import { useStore } from '@/store/createStore';
import { Button, EmptyState, GridIcon, useMediaQuery, WarningIcon } from '@/ui/kit';
import { lastOf, stepsOf } from '../line';
import { memory } from '../memory';
import { SetupPicker } from '../SetupPicker';
import { situation } from '../words';
import type { Deal } from './deal';
import { Dock } from './Dock';
import type { Drill } from './drill';
import { ScoreLine, Situations } from './Practice';
import { RangeSheet } from './RangeSheet';
import { Scene } from './Scene';
import { useCommands } from './useCommands';
import { Verdict } from './Verdict';
import { FOCUS_WORDS } from './words';
import './drill.css';

/** Room for the numbers beside the table, and for the list of situations under them. */
const BROAD = '(min-width: 1000px)';
const LISTED = '(min-width: 1000px) and (min-height: 720px)';

interface DrillViewProps {
  readonly drill: Drill;
  readonly index: ChartIndex;
}

/** One question after the other: a table, two cards, and what to do with them. */
export function DrillView({ drill, index }: DrillViewProps) {
  const isBroad = useMediaQuery(BROAD);
  const isListed = useMediaQuery(LISTED);
  const state = useStore(drill);
  const log = useStore(memory, (all) => all.drill);
  const [showsRange, setShowsRange] = useState(false);
  useEffect(() => drill.open(index), [drill, index]);
  useCommands((command) => {
    if (command.do === 'next') return drill.next();
    if (state.at === 'question' && command.index < lastOf(state.deal.trail).actions.length) drill.answer(command.index);
  });

  const { setup, focus } = log;
  const { name, short } = FOCUS_WORDS[focus];
  const situations = <Situations log={log} onChoose={(next) => drill.choose({ focus: next })} />;
  const tools = (
    <div className="r-tools">
      <SetupPicker
        index={index}
        setup={setup}
        onChange={(next) => drill.choose({ setup: next })}
        spoken={`${setup.players} players, ${setup.depth} big blinds, ${name}`}
        more={!isListed && situations}
      >
        {isListed ? `${setup.players} players, ${setup.depth} bb` : isBroad ? `${setup.players} players, ${setup.depth} bb, ${name.toLowerCase()}` : `${setup.players} · ${setup.depth} bb · ${short}`}
      </SetupPicker>
      <ScoreLine log={log} isRoomy={isBroad} />
    </div>
  );

  if (state.at === 'nothing' || state.at === 'failure') {
    const hasFailed = state.at === 'failure';
    return (
      <div className="r-drill">
        {tools}
        <EmptyState
          icon={hasFailed ? <WarningIcon /> : <GridIcon />}
          title={hasFailed ? 'The charts did not load' : 'Nothing to practise here yet'}
          text={hasFailed ? 'Check your connection, then try again.' : 'There are no charts for this. Choose another table or another situation.'}
          action={
            hasFailed || focus !== 'all' ? (
              <Button variant="primary" onClick={() => (hasFailed ? drill.open(index) : drill.choose({ focus: 'all' }))}>
                {hasFailed ? 'Try again' : 'All situations'}
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  const deal = state.at === 'start' ? null : state.deal;
  return (
    <div className="r-drill">
      {tools}
      {deal && (
        <>
          <Scene trail={deal.trail} cards={deal.cards} />
          <div className="r-told" role="status">
            {state.at === 'answer' ? <Verdict deal={deal} answer={state.answer} isRoomy={isBroad} /> : <Question deal={deal} />}
          </div>
          <Dock deal={deal} isAnswered={state.at === 'answer'} onAnswer={drill.answer} onNext={drill.next} onRange={() => setShowsRange(true)} />
          <RangeSheet deal={deal} open={showsRange} onClose={() => setShowsRange(false)} />
        </>
      )}
      {isListed && situations}
    </div>
  );
}

function Question({ deal: { trail, hand, cards } }: { readonly deal: Deal }) {
  const [past, seat] = situation(stepsOf(trail), lastOf(trail).position ?? 'BB');
  return (
    <div className="r-question">
      <h2>
        <span>{past},</span> <span>{seat}</span>
      </h2>
      <p>
        What do you do with <abbr title={handName(cards)}>{className(hand)}</abbr>?
      </p>
    </div>
  );
}
