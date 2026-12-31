'use client';

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Search, X } from 'lucide-react';
import { DomainIcon } from '@/components/ui/DomainIcon';
import { Flag } from '@/components/ui/Flag';
import { cn } from '@/lib/utils/cn';
import { useNavigation } from '@/lib/context/NavigationContext';
import { ui } from '@/lib/utils/i18n';
import type { DomainDefinition } from '@/lib/domains/types';

interface Country {
  geoCode: string;
  /** In English, as in the data */
  geoName: string;
  /** In the page's language */
  name: string;
}

/** A domain, or one of its indicators */
export interface SearchableView {
  domain: DomainDefinition;
  indicatorId: string | null;
  /** In the page's language */
  name: string;
  /** Of an indicator: its domain, in the page's language */
  context: string | null;
  nameEn: string;
}

interface SearchInputProps {
  countries: Country[];
  views: SearchableView[];
  onSelect: (geoCode: string) => void;
  onViewSelect: (domainId: string, indicatorId: string | null) => void;
}

type Result = { key: string; country: Country } | { key: string; view: SearchableView };

const MAX_COUNTRIES = 6;
const MAX_VIEWS = 20;

/** Without accents, nor the Arabic letters that people type one for the other. CO₂ reads CO2, and phones type ’ for '. Hiragana finds katakana. */
function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u064b-\u0655\u3099\u309a]/g, '')
    .replace(/[\u3041-\u3096]/g, (kana) => String.fromCharCode(kana.charCodeAt(0) + 0x60))
    .replace(/[\u0649\u06cc]/g, '\u064a')
    .replace(/\u06a9/g, '\u0643')
    .replace(/[\u06c1\u0629]/g, '\u0647')
    .replace(/[\u2018\u2019]/g, "'");
}

/**
 * 0 when a name starts with the text, 1 when one of its words does, 2 when it is further inside or
 * in brackets, where the units are: "PIB" finds the GDP before the shares of it. null without it.
 */
function matchRank(names: string[], text: string): number | null {
  const ranks = names.map(normalize).filter((name) => name.includes(text)).map((name) => {
    if (name.startsWith(text)) return 0;
    const main = name.replace(/\(.*?\)/g, '');
    return [' ', "'", '-', '/'].some((before) => main.includes(before + text)) ? 1 : 2;
  });
  return ranks.length > 0 ? Math.min(...ranks) : null;
}

/** The closest names first; those as close keep their order */
function findBest<T>(items: T[], namesOf: (item: T) => string[], text: string, max: number) {
  const found = items
    .flatMap((item) => {
      const rank = matchRank(namesOf(item), text);
      return rank === null ? [] : [{ item, rank }];
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, max);
  return { items: found.map(({ item }) => item), rank: found[0]?.rank ?? Infinity };
}

/** Countries and indicators stay apart; the group with the closest name comes first */
function search(countries: Country[], views: SearchableView[], query: string): Result[] {
  const text = normalize(query.trim());
  if (text === '') return [];
  const places = findBest(countries, (c) => [c.name, c.geoName], text, MAX_COUNTRIES);
  const figures = findBest(views, (v) => [v.name, v.nameEn], text, MAX_VIEWS);
  const placeResults: Result[] = places.items.map((country) => ({ key: country.geoCode, country }));
  const figureResults: Result[] = figures.items.map((view) => ({ key: `${view.domain.id}/${view.indicatorId ?? ''}`, view }));
  return figures.rank < places.rank ? [...figureResults, ...placeResults] : [...placeResults, ...figureResults];
}

export function SearchInput({ countries, views, onSelect, onViewSelect }: SearchInputProps) {
  const { locale } = useNavigation();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const results = useMemo(() => search(countries, views, query), [countries, views, query]);

  const handleSelect = useCallback((result: Result) => {
    if ('country' in result) onSelect(result.country.geoCode);
    else onViewSelect(result.view.domain.id, result.view.indicatorId);
    setQuery('');
    setOpen(false);
    setActiveIndex(-1);
  }, [onSelect, onViewSelect]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Enter and the arrows first serve to choose the characters, in Japanese or Chinese
    if (!open || results.length === 0 || e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      const result = results[activeIndex];
      if (result) handleSelect(result);
    } else if (e.key === 'Escape') {
      setQuery('');
      setOpen(false);
    }
  };

  useEffect(() => {
    setActiveIndex(-1);
    setOpen(query.trim().length > 0);
  }, [query]);

  // Scroll active item into view
  useEffect(() => {
    if (activeIndex < 0 || !listRef.current) return;
    const item = listRef.current.children[activeIndex] as HTMLElement | undefined;
    item?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  // Close on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (!inputRef.current?.closest('[data-search-root]')?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  return (
    <div data-search-root className="relative">
      <div className="relative">
        <Search
          size={15}
          className="absolute start-2.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={ui('searchPlaceholder', locale)}
          className={cn(
            'w-full ps-8 pe-8 py-2 rounded-md text-sm',
            'bg-base border border-border-default',
            'text-text-primary placeholder:text-text-muted',
            'focus:outline-none focus:border-border-accent focus:ring-1 focus:ring-accent-blue/30',
            'transition-colors duration-100'
          )}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-controls="search-listbox"
        />
        {query && (
          <button
            onClick={() => { setQuery(''); setOpen(false); inputRef.current?.focus(); }}
            className="absolute end-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-secondary"
            aria-label={ui('clear', locale)}
          >
            <X size={15} />
          </button>
        )}
      </div>

      {open && results.length > 0 && (
        <ul
          ref={listRef}
          id="search-listbox"
          role="listbox"
          className={cn(
            'absolute top-full start-0 end-0 mt-1 z-50',
            'bg-overlay border border-border-default rounded-md shadow-lg',
            'overflow-hidden max-h-72 overflow-y-auto'
          )}
        >
          {results.map((result, i) => (
            <li
              key={result.key}
              role="option"
              aria-selected={i === activeIndex}
              className={cn(
                'flex items-center gap-2 px-3 py-2 cursor-pointer text-sm',
                'transition-colors duration-75',
                i === activeIndex
                  ? 'bg-elevated text-text-primary'
                  : 'text-text-secondary hover:bg-elevated hover:text-text-primary'
              )}
              onMouseDown={(e) => {
                e.preventDefault();
                handleSelect(result);
              }}
              onMouseEnter={() => setActiveIndex(i)}
            >
              {'country' in result ? (
                <>
                  <Flag code={result.country.geoCode} />
                  <span>{result.country.name}</span>
                  <span className="ms-auto text-2xs text-text-muted">{result.country.geoCode}</span>
                </>
              ) : (
                <>
                  <DomainIcon definition={result.view.domain} className="flex-shrink-0 text-text-muted" />
                  <span className="min-w-0">
                    {result.view.name}
                    {result.view.context && <span className="block text-xs text-text-muted">{result.view.context}</span>}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {open && query.trim().length > 0 && results.length === 0 && (
        <div className="absolute top-full start-0 end-0 mt-1 z-50 bg-overlay border border-border-default rounded-md shadow-lg px-3 py-2 text-sm text-text-muted">
          {ui('noResults', locale, { query })}
        </div>
      )}
    </div>
  );
}
