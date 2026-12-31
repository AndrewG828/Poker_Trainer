import { useEffect } from 'react';

const find = (selector: string): HTMLElement | null => document.querySelector<HTMLElement>(selector);

/** What had the focus leaves together with its page. The next page takes it over, as every new screen does. */
export function useFocusKept(page: unknown): void {
  useEffect(() => {
    if (document.activeElement === document.body) (find('.fr-table .dock') ?? find('.fr [data-scroller]'))?.focus({ preventScroll: true });
  }, [page]);
}
