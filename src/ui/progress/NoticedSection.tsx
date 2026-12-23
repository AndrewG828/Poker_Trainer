import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Tendency } from '@/brain/types';
import { brain } from '@/game/app';
import { formatPercent } from '@/poker/format';
import { useStore } from '@/store/createStore';
import { loadMemory } from '@/store/memory';
import { settings } from '@/store/settings';
import { Button, ChevronRightIcon, Section, Spinner, useShell } from '@/ui/kit';
import { exploitWord } from '@/ui/settings/words';
import { noticesOf } from './noticed';
import type { Notice } from './noticed';

/** The memory is only read when a table opens. Without one the bots have to be reminded first. */
async function ask(): Promise<readonly Tendency[]> {
  const known = await brain.tendencies('hero');
  const memory = loadMemory();
  if (memory === null || known.some(({ chances }) => chances > 0)) return known;
  await brain.importMemory(memory).catch(() => {}); // written by another version of the bots: then they know nothing yet
  return brain.tendencies('hero');
}

type Answer = readonly Tendency[] | 'waiting' | 'failed';

/**
 * What the adaptive bots know about the player. The bots are a download of some megabytes, so nobody is asked before
 * the player gets here.
 */
export function NoticedSection() {
  const place = useRef<HTMLDivElement>(null);
  const [answer, setAnswer] = useState<Answer>('waiting');
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let isOver = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        ask().then(
          (known) => !isOver && setAnswer(known),
          () => !isOver && setAnswer('failed'),
        );
      },
      { rootMargin: '200px' },
    );
    observer.observe(place.current!);
    return () => {
      isOver = true;
      observer.disconnect();
    };
  }, [turn]);

  const retry = () => {
    setAnswer('waiting');
    setTurn(turn + 1);
  };
  return (
    <div ref={place}>
      <Section title="What the bots have noticed" card={false}>
        <div className="pg-card k-surface">
          <Answered answer={answer} onRetry={retry} />
        </div>
      </Section>
    </div>
  );
}

const Say = ({ title, children }: { readonly title: string; readonly children: ReactNode }) => (
  <>
    <h3 className="pg-say">{title}</h3>
    <p className="pg-text">{children}</p>
  </>
);

function Answered({ answer, onRetry }: { readonly answer: Answer; readonly onRetry: () => void }) {
  const exploit = useStore(settings, (s) => s.exploit);
  const { openSettings } = useShell();
  if (answer === 'waiting') {
    return (
      <div className="pg-waiting">
        <Spinner label="Asking the bots" />
      </div>
    );
  }
  if (answer === 'failed') {
    return (
      <>
        <Say title="The bots do not answer">Their part of the app could not be loaded. Check your connection.</Say>
        <Button onClick={onRetry}>Try again</Button>
      </>
    );
  }
  const strength = (
    <button type="button" className="pg-more" onClick={openSettings}>
      <span>How strongly they may do it</span>
      <span className="pg-more-value">{exploitWord(exploit)}</span>
      <ChevronRightIcon size={16} />
    </button>
  );
  if (exploit === 0) {
    return (
      <>
        <Say title="They do not use your habits">You have told the adaptive bots not to lean on what they notice, so they play the same against everybody.</Say>
        {strength}
      </>
    );
  }
  const notices = noticesOf(answer);
  if (notices.length === 0) {
    return <Say title="Nothing stands out so far">Adaptive bots compare each of your decisions with balanced play. When something keeps coming back they lean on it, and you will read here what it is.</Say>;
  }
  return (
    <>
      <h3 className="pg-say">{notices.length === 1 ? 'Adaptive bots lean on one habit of yours' : `Adaptive bots lean on these ${notices.length} habits of yours`}</h3>
      <ul className="pg-notices">
        {notices.map((notice) => (
          <NoticeRow key={notice.key} notice={notice} />
        ))}
      </ul>
      {strength}
    </>
  );
}

const LEVELS = { 'a little': 1, clearly: 2, strongly: 3 } as const;

const NoticeRow = ({ notice: { title, answer, you, balanced, chances, strength } }: { readonly notice: Notice }) => (
  <li>
    <div className="pg-notice-head">
      <h4>{title}</h4>
      <span className="pg-strength" data-level={LEVELS[strength]}>
        <i />
        <i />
        <i />
        {strength}
      </span>
    </div>
    <p>
      You {formatPercent(you)}, balanced play {formatPercent(balanced)}, in {chances.toLocaleString('en-US')} chances. {answer}
    </p>
  </li>
);
