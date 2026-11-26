'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

interface SearchEntry {
  type: 'city' | 'month' | 'species' | 'park';
  title: string;
  subtitle: string;
  url: string;
  haystack: string;
}

interface Strings {
  label: string;
  placeholder: string;
  loading: string;
  error: string;
  results: string;
  indexed: string;
  nothing: string;
  browseCities: string;
  season: string;
  howData: string;
  types: Record<SearchEntry['type'], string>;
}

interface Props {
  indexUrl: string;
  strings: Strings;
  browse: { cities: string; season: string; about: string };
}

export function SearchClient({ indexUrl, strings, browse }: Props) {
  const [entries, setEntries] = useState<SearchEntry[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let active = true;
    fetch(indexUrl)
      .then((response) => {
        if (!response.ok) throw new Error('Search index unavailable');
        return response.json();
      })
      .then((data) => {
        if (!active) return;
        setEntries(data.entries || []);
        setStatus('ready');
      })
      .catch(() => {
        if (active) setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [indexUrl]);

  const results = useMemo(() => {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return entries
      .filter((entry) => terms.every((term) => entry.haystack.includes(term)))
      .slice(0, 40);
  }, [entries, query]);

  const cards = [
    { href: browse.cities, label: strings.browseCities },
    { href: browse.season, label: strings.season },
    { href: browse.about, label: strings.howData },
  ];

  return (
    <div>
      <label htmlFor="site-search" className="eyebrow">
        {strings.label}
      </label>
      <input
        id="site-search"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={strings.placeholder}
        autoComplete="off"
        autoFocus
        className="mt-3 w-full rounded-2xl border border-line bg-white/70 px-5 py-4 font-display text-xl text-ink outline-none transition placeholder:text-muted/70 focus:border-forest"
      />

      <p className="mt-3 text-xs text-muted" aria-live="polite">
        {status === 'loading' && strings.loading}
        {status === 'error' && strings.error}
        {status === 'ready' &&
          (query.trim()
            ? strings.results
                .replace('{count}', String(results.length))
                .replace('{plus}', results.length === 40 ? '+' : '')
            : strings.indexed.replace('{count}', String(entries.length)))}
      </p>

      {query.trim() && results.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {results.map((entry) => (
            <li key={`${entry.type}-${entry.url}`}>
              <Link
                href={entry.url}
                className="flex flex-wrap items-baseline justify-between gap-2 px-1 py-4 transition hover:text-forest"
              >
                <span>
                  <span className="font-display text-lg">{entry.title}</span>
                  <span className="mt-1 block text-sm text-muted">{entry.subtitle}</span>
                </span>
                <span className="rounded-full border border-line px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                  {strings.types[entry.type]}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {query.trim() && results.length === 0 && status === 'ready' && (
        <div className="mt-6 rounded-2xl border border-line bg-sand/50 p-5 text-sm text-muted">
          {strings.nothing.replace('{query}', query)}
        </div>
      )}

      {!query.trim() && (
        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          {cards.map((item) => (
            <Link key={item.href} href={item.href} className="card p-5 text-sm">
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
