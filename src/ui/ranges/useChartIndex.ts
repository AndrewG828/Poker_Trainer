import { useEffect, useState } from 'react';
import type { Brain, ChartIndex } from '@/brain/types';

export interface Opening {
  /** Null until the charts are there. */
  readonly index: ChartIndex | null;
  /** 0..1 */
  readonly progress: number;
  readonly hasFailed: boolean;
  readonly retry: () => void;
}

/** Starts the brain, which brings the charts, and tells how far it is. */
export function useChartIndex(brain: Pick<Brain, 'init' | 'chartIndex'>): Opening {
  const [index, setIndex] = useState<ChartIndex | null>(null);
  const [progress, setProgress] = useState(0);
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isWanted = true;
    const open = async () => {
      try {
        await brain.init((status) => {
          if (isWanted) setProgress(status.progress);
        });
        const found = await brain.chartIndex();
        if (isWanted) setIndex(found);
      } catch {
        if (isWanted) setHasFailed(true);
      }
    };
    void open();
    return () => {
      isWanted = false;
    };
  }, [brain, attempt]);

  const retry = () => {
    setHasFailed(false);
    setAttempt((n) => n + 1);
  };
  return { index, progress, hasFailed, retry };
}
