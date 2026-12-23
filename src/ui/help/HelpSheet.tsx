import { useLayoutEffect, useRef, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { Segmented, Sheet } from '@/ui/kit';
import { Basics } from './Basics';
import { BotsHelp } from './BotsHelp';
import { CoachHelp } from './CoachHelp';
import { Glossary } from './Glossary';
import { Rankings } from './Rankings';
import './help.css';

type Part = 'basics' | 'coach' | 'bots' | 'hands' | 'words';

const PARTS: readonly { readonly value: Part; readonly label: string; readonly Content: ComponentType }[] = [
  { value: 'basics', label: 'Basics', Content: Basics },
  { value: 'coach', label: 'Coach', Content: CoachHelp },
  { value: 'bots', label: 'Bots', Content: BotsHelp },
  { value: 'hands', label: 'Hands', Content: Rankings },
  { value: 'words', label: 'Words', Content: Glossary },
];

interface HelpSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  /** What comes after the rules, for somebody who has just read them. */
  readonly afterBasics?: ReactNode;
}

/** What one has to know to use the app, in five short parts. The switch stays at the bottom, where the thumb is. */
export default function HelpSheet({ open, onClose, afterBasics }: HelpSheetProps) {
  const [part, setPart] = useState<Part>('basics');
  const top = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    top.current?.parentElement?.scrollTo(0, 0); // every part starts at its beginning
  }, [part]);
  const { Content } = PARTS.find(({ value }) => value === part) ?? PARTS[0];
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="How it works"
      className="h"
      footer={<Segmented label="Part" options={PARTS} value={part} onChange={setPart} className="h-parts" />}
    >
      <div ref={top} className="h-part">
        <Content />
        {part === 'basics' && afterBasics}
      </div>
    </Sheet>
  );
}
