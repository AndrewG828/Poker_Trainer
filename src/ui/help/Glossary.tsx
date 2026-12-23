import { useRef, useState } from 'react';
import { CloseIcon, IconButton, SearchIcon, Section } from '@/ui/kit';
import { findTerms } from './search';

/** Every poker word the coach uses. */
export function Glossary() {
  const [query, setQuery] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const terms = findTerms(query);
  const clear = () => {
    setQuery('');
    field.current?.focus();
  };
  return (
    <>
      <div className="h-search">
        <SearchIcon size={20} />
        <input
          ref={field}
          type="search"
          value={query}
          placeholder="Search"
          aria-label="Search the words"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          onChange={(e) => setQuery(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur(); // the results are there already; this puts the keyboard away
          }}
        />
        {query && (
          <IconButton surface="plain" size="sm" label="Clear the search" onClick={clear}>
            <CloseIcon size={18} />
          </IconButton>
        )}
      </div>
      <p className="sr-only" role="status">
        {query && `${terms.length} found`}
      </p>
      {terms.length > 0 ? (
        <Section>
          <dl className="h-words">
            {terms.map(({ title, text }) => (
              <div key={title}>
                <dt>{title}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </Section>
      ) : (
        <p className="h-nothing">No word matches “{query.trim()}”.</p>
      )}
    </>
  );
}
