import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronRight,
  Clock3,
  Film,
  Search as SearchIcon,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from '../components/Icons';
import { MediaCard } from '../components/MediaCard';
import { GridSkeleton } from '../components/Skeletons';
import { EmptyState, ErrorState } from '../components/States';
import { useApp } from '../state/AppState';
import { useAsync, useDebounced, useInfinite, useInfiniteScroll } from '../lib/hooks';
import { fetchList, posterUrl, searchForgiving, searchMedia } from '../lib/tmdb';
import { findMoviesByDescription, isAiEnabled } from '../lib/ai';
import { formatScore, mediaLabel, yearOf } from '../lib/format';
import { didYouMean, rankTitles } from '../lib/fuzzy';
import type { MediaSummary } from '../lib/types';

type Tab = 'multi' | 'movie' | 'tv';

const TABS: { value: Tab; label: string }[] = [
  { value: 'multi', label: 'All' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'TV Shows' },
];

const AI_EXAMPLES = [
  { label: 'Neon detective', text: 'a detective in a rainy neon city who loses his memory' },
  { label: 'Space survival', text: 'a crew fighting to survive on a derelict spaceship' },
  { label: 'Feel-good classic', text: 'a feel-good underdog story about chasing a dream' },
];

/** Wraps the literal part of the title the user typed, so suggestions read fast. */
function highlightTitle(title: string, fragment: string) {
  const needle = fragment.trim();
  if (needle.length < 2) return title;
  const index = title.toLowerCase().indexOf(needle.toLowerCase());
  if (index < 0) return title;
  return (
    <>
      {title.slice(0, index)}
      <mark>{title.slice(index, index + needle.length)}</mark>
      {title.slice(index + needle.length)}
    </>
  );
}

function interleave(a: MediaSummary[], b: MediaSummary[]): MediaSummary[] {
  const out: MediaSummary[] = [];
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i += 1) {
    if (a[i]) out.push(a[i]);
    if (b[i]) out.push(b[i]);
  }
  return out;
}

export function Search() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const query = params.get('q') || '';
  const { recentSearches, addRecentSearch, clearRecentSearches } = useApp();
  const [input, setInput] = useState(query);
  const [tab, setTab] = useState<Tab>('multi');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [aiDescription, setAiDescription] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiResults, setAiResults] = useState<MediaSummary[] | null>(null);
  const [aiNotice, setAiNotice] = useState('');
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<MediaSummary[]>([]);
  const [suggestIndex, setSuggestIndex] = useState(-1);
  const blurTimer = useRef(0);
  const debouncedQuery = useDebounced(query.trim(), 420);
  const typedQuery = useDebounced(input.trim(), 240);
  const enabled = debouncedQuery.length >= 2;

  useEffect(() => {
    setInput(query);
  }, [query]);

  const list = useInfinite<MediaSummary>(
    (page) => searchMedia(tab, debouncedQuery, page),
    [debouncedQuery, tab],
    enabled,
  );
  const sentinel = useInfiniteScroll(
    list.loadMore,
    enabled && !list.loading && !list.loadingMore && list.hasMore && !list.error,
  );

  const trendingMovies = useAsync(() => fetchList('movie', 'trending'), []);
  const trendingTv = useAsync(() => fetchList('tv', 'trending'), []);
  const trending = useMemo(
    () => interleave(trendingMovies.data?.items || [], trendingTv.data?.items || []).slice(0, 12),
    [trendingMovies.data, trendingTv.data],
  );

  // A local catalogue sample powers typo-tolerant suggestions: TMDB's search is
  // close to exact, so a misspelling needs our own ranking to still land. Popular
  // plus all-time greats keeps classics like Inception in reach.
  const popularMovies = useAsync(() => fetchList('movie', 'popular'), []);
  const popularTv = useAsync(() => fetchList('tv', 'popular'), []);
  const topMovies = useAsync(() => fetchList('movie', 'top_rated'), []);
  const topTv = useAsync(() => fetchList('tv', 'top_rated'), []);
  const suggestionPool = useMemo(() => {
    const seen = new Set<string>();
    const pool: MediaSummary[] = [];
    for (const item of [
      ...trending,
      ...(popularMovies.data?.items || []),
      ...(popularTv.data?.items || []),
      ...(topMovies.data?.items || []),
      ...(topTv.data?.items || []),
    ]) {
      const key = `${item.mediaType}-${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pool.push(item);
    }
    return pool;
  }, [trending, popularMovies.data, popularTv.data, topMovies.data, topTv.data]);

  const typedLength = input.trim().length;
  // Stays open while the debounce catches up, so the list never flickers.
  const suggestable = suggestOpen && typedLength >= 2;

  useEffect(() => {
    if (!suggestable) {
      setSuggestions([]);
      setSuggestIndex(-1);
      return undefined;
    }
    let cancelled = false;
    const local = rankTitles(typedQuery, suggestionPool, (item) => item.title, 6).map(
      (entry) => entry.item,
    );
    // Show the local hits immediately, then let the network refine them.
    setSuggestions(local);
    setSuggestIndex(-1);

    // A spelling close to a known title is searched as that title, which is how a
    // typo still returns the real catalogue entry rather than a hunch.
    const correction = didYouMean(typedQuery, suggestionPool, (item) => item.title);

    const merge = (groups: MediaSummary[][]) => {
      const merged: MediaSummary[] = [];
      const seen = new Set<string>();
      for (const item of groups.flat()) {
        const key = `${item.mediaType}-${item.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(item);
      }
      return merged.slice(0, 6);
    };

    Promise.all([
      searchMedia('multi', typedQuery, 1).catch(() => null),
      correction && correction.item.title !== typedQuery
        ? searchMedia('multi', correction.item.title, 1).catch(() => null)
        : Promise.resolve(null),
      searchForgiving(typedQuery).catch(() => []),
    ]).then(([exact, fixed, forgiving]) => {
      if (cancelled) return;
      setSuggestions(
        merge([
          exact ? exact.items : [],
          fixed ? fixed.items : [],
          forgiving || [],
          local,
        ]),
      );
    });

    return () => {
      cancelled = true;
    };
  }, [suggestable, typedQuery, suggestionPool]);

  // While the grid is empty, look for a corrected title: first among the cached
  // catalogue, then through the forgiving search when the cache has no idea.
  const [networkNearMiss, setNetworkNearMiss] = useState<MediaSummary | null>(null);
  const emptyGrid = enabled && !list.loading && list.items.length === 0;
  const guess = useMemo(
    () =>
      emptyGrid
        ? (didYouMean(debouncedQuery, suggestionPool, (item) => item.title)?.item ?? null)
        : null,
    [emptyGrid, debouncedQuery, suggestionPool],
  );

  useEffect(() => {
    if (!emptyGrid || guess) {
      setNetworkNearMiss(null);
      return undefined;
    }
    let cancelled = false;
    searchForgiving(debouncedQuery)
      .then((items) => {
        if (!cancelled) setNetworkNearMiss(items[0] || null);
      })
      .catch(() => {
        if (!cancelled) setNetworkNearMiss(null);
      });
    return () => {
      cancelled = true;
    };
  }, [emptyGrid, guess, debouncedQuery]);

  const nearMiss = guess ?? networkNearMiss;

  const openSuggestion = (media: MediaSummary) => {
    addRecentSearch(media.title);
    setSuggestOpen(false);
    setSuggestions([]);
    setSuggestIndex(-1);
    navigate(`/title/${media.mediaType}/${media.id}`);
  };

  const closeSuggest = () => {
    setSuggestOpen(false);
    setSuggestIndex(-1);
  };

  const submit = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      navigate('/search', { replace: true });
      return;
    }
    addRecentSearch(trimmed);
    navigate(`/search?q=${encodeURIComponent(trimmed)}`, { replace: true });
  };

  /** Resolve AI title suggestions against TMDB so only real titles are shown. */
  const runAi = async () => {
    const description = aiDescription.trim();
    if (description.length < 8) {
      setAiNotice('Describe a movie in at least a few words.');
      return;
    }
    if (!isAiEnabled()) {
      setAiNotice('AI movie finder is not configured on this device.');
      return;
    }

    setAiBusy(true);
    setAiNotice('');
    setAiResults(null);
    try {
      const { titles, declined } = await findMoviesByDescription(description);
      if (declined || !titles.length) {
        setAiNotice('I only find movies. Describe the kind of film or show you want to watch.');
        setAiResults([]);
        return;
      }

      const resolved = await Promise.all(
        titles.map(async (title) => {
          try {
            const found = await searchMedia('movie', title, 1);
            return found.items[0] || null;
          } catch {
            return null;
          }
        }),
      );
      const unique = resolved.filter(
        (item, position): item is MediaSummary =>
          Boolean(item) && resolved.findIndex((other) => other?.id === item?.id) === position,
      );
      setAiResults(unique);
      if (!unique.length) {
        setAiNotice('No matches in our catalogue. Try describing a better-known movie.');
      }
    } catch (error) {
      setAiNotice(error instanceof Error ? error.message : 'AI service is unavailable right now.');
    } finally {
      setAiBusy(false);
    }
  };

  const hasQuery = query.trim().length > 0;
  const resultCount = list.totalResults;
  const showLoading = enabled && list.loading;

  return (
    <div className="page search-page">
      <header className="page-head">
        <div className="page-head-main">
          <span className="eyebrow">
            <SearchIcon size={13} /> Discover
          </span>
          <h1 className="page-title">Search</h1>
          <p className="page-sub">Find a movie or series by title.</p>
        </div>
      </header>

      <div className="search-field">
        <form
          className="search-form"
          onSubmit={(event) => {
            event.preventDefault();
            closeSuggest();
            submit(input);
          }}
          role="search"
        >
          <SearchIcon size={20} />
          <input
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onFocus={() => setSuggestOpen(true)}
            onBlur={() => {
              window.clearTimeout(blurTimer.current);
              blurTimer.current = window.setTimeout(() => setSuggestOpen(false), 140);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                closeSuggest();
                return;
              }
              if (!suggestions.length) return;
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setSuggestIndex((current) => (current + 1) % suggestions.length);
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setSuggestIndex((current) =>
                  current <= 0 ? suggestions.length - 1 : current - 1,
                );
              } else if (event.key === 'Enter' && suggestIndex >= 0) {
                event.preventDefault();
                const picked = suggestions[suggestIndex];
                if (picked) openSuggestion(picked);
              }
            }}
            placeholder="Search movies or TV shows…"
            aria-label="Search movies and TV shows"
            aria-autocomplete="list"
            aria-expanded={suggestable && suggestions.length > 0}
            aria-controls="search-suggestions"
            spellCheck={false}
            autoComplete="off"
          />
          {input && (
            <button
              type="button"
              className="search-clear"
              aria-label="Clear search"
              onClick={() => {
                setInput('');
                closeSuggest();
                submit('');
                inputRef.current?.focus();
              }}
            >
              <X size={16} />
            </button>
          )}
          <button type="submit" className="button primary search-submit">
            Search
          </button>
        </form>

        {suggestable && suggestions.length > 0 && (
          <div
            className="search-suggest"
            id="search-suggestions"
            role="listbox"
            aria-label="Title suggestions"
            onPointerDown={() => window.clearTimeout(blurTimer.current)}
          >
            {suggestions.map((media, position) => {
              const poster = posterUrl(media.posterPath, 'w92');
              const year = yearOf(media.releaseDate);
              const meta = [
                year,
                mediaLabel(media.mediaType),
                media.voteAverage > 0 ? `★ ${formatScore(media.voteAverage)}` : null,
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <button
                  key={`${media.mediaType}-${media.id}`}
                  type="button"
                  role="option"
                  aria-selected={position === suggestIndex}
                  className={`search-suggest-item${position === suggestIndex ? ' active' : ''}`}
                  onClick={() => openSuggestion(media)}
                >
                  {poster ? (
                    <img className="search-suggest-thumb" src={poster} alt="" loading="lazy" />
                  ) : (
                    <span className="search-suggest-thumb empty" aria-hidden="true">
                      <Film size={16} />
                    </span>
                  )}
                  <span className="search-suggest-copy">
                    <strong className="search-suggest-title">
                      {highlightTitle(media.title, input)}
                    </strong>
                    <span className="search-suggest-meta">{meta}</span>
                  </span>
                  <ChevronRight size={15} className="search-suggest-go" aria-hidden="true" />
                </button>
              );
            })}
            <button
              type="button"
              className="search-suggest-all"
              onClick={() => {
                closeSuggest();
                submit(input);
              }}
            >
              <SearchIcon size={14} /> See all results for “{input.trim()}”
            </button>
          </div>
        )}
      </div>

      <section className="search-block ai-find" aria-labelledby="ai-find-title">
        <div className="ai-find-head">
          <span className="ai-find-icon">
            <Sparkles size={19} />
          </span>
          <div className="ai-find-copy">
            <div className="ai-find-title-row">
              <h2 id="ai-find-title">Find a movie with AI</h2>
              <span className="ai-find-badge">Movies only</span>
            </div>
            <p>Describe a plot, a mood, or a scene. You get a real movie list — nothing else.</p>
          </div>
        </div>
        <form
          className="ai-find-form"
          onSubmit={(event) => {
            event.preventDefault();
            void runAi();
          }}
        >
          <div className="ai-find-input-wrap">
            <textarea
              value={aiDescription}
              onChange={(event) => setAiDescription(event.target.value)}
              placeholder="e.g. a detective in a rainy neon city who loses his memory…"
              aria-label="Describe the movie you want"
              maxLength={500}
              rows={2}
            />
            <span className="ai-find-count">{aiDescription.length}/500</span>
          </div>
          <div className="ai-find-actions">
            <div className="ai-find-suggestions" aria-label="Example descriptions">
              {AI_EXAMPLES.map((example) => (
                <button
                  key={example.label}
                  type="button"
                  className="ai-find-suggestion"
                  onClick={() => setAiDescription(example.text)}
                >
                  {example.label}
                </button>
              ))}
            </div>
            <button type="submit" className="button primary" disabled={aiBusy}>
              {aiBusy ? (
                <>
                  <span className="spinner" /> Finding…
                </>
              ) : (
                <>
                  <Sparkles size={16} /> Find movies
                </>
              )}
            </button>
          </div>
        </form>
        {aiNotice && (
          <p className="ai-find-notice" role="status">
            {aiNotice}
          </p>
        )}
        {aiResults && aiResults.length > 0 && (
          <div className="media-grid compact ai-find-results">
            {aiResults.map((media) => (
              <MediaCard key={`${media.mediaType}-${media.id}`} media={media} />
            ))}
          </div>
        )}
      </section>


      {!hasQuery ? (
        <>
          {recentSearches.length > 0 && (
            <section className="search-block">
              <div className="row-head">
                <div>
                  <h2>
                    <Clock3 size={17} className="head-icon" /> Recent searches
                  </h2>
                </div>
                <button type="button" className="text-button" onClick={clearRecentSearches}>
                  <Trash2 size={14} /> Clear
                </button>
              </div>
              <div className="chips">
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    className="chip ghost"
                    onClick={() => {
                      setInput(term);
                      submit(term);
                    }}
                  >
                    {term}
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="search-block">
            <div className="row-head">
              <div>
                <h2>
                  <TrendingUp size={18} className="head-icon" /> Trending this week
                </h2>
                <p>Not sure what to watch? Start here.</p>
              </div>
            </div>
            {trendingMovies.loading && trendingTv.loading ? (
              <GridSkeleton count={12} />
            ) : (
              <div className="media-grid compact">
                {trending.map((media) => (
                  <MediaCard key={`${media.mediaType}-${media.id}`} media={media} />
                ))}
              </div>
            )}
          </section>
        </>
      ) : query.trim().length < 2 ? (
        <EmptyState
          icon={<SearchIcon size={26} />}
          title="Keep typing"
          message="Enter at least two characters to search."
        />
      ) : (
        <>
          <div className="search-toolbar">
            <div className="chips" role="tablist" aria-label="Search filters">
              {TABS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.value}
                  className={`chip${tab === item.value ? ' active' : ''}`}
                  onClick={() => setTab(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {enabled && !showLoading && resultCount > 0 && (
              <span className="result-count">
                {resultCount.toLocaleString()} result{resultCount === 1 ? '' : 's'} for{' '}
                <strong>{debouncedQuery}</strong>
              </span>
            )}
          </div>

          {showLoading ? (
            <GridSkeleton count={18} />
          ) : list.error && !list.items.length ? (
            <ErrorState message={list.error} onRetry={list.reload} />
          ) : list.items.length === 0 ? (
            <EmptyState
              icon={<SearchIcon size={26} />}
              title={`No matches for “${debouncedQuery}”`}
              message={
                nearMiss
                  ? 'The spelling did not match anything, but this looks close.'
                  : 'Check the spelling or try a different title.'
              }
              action={
                <div className="search-empty-actions">
                  {nearMiss && (
                    <button
                      type="button"
                      className="button primary"
                      onClick={() => openSuggestion(nearMiss)}
                    >
                      Did you mean “{nearMiss.title}”?
                    </button>
                  )}
                  <button
                    type="button"
                    className="button glass"
                    onClick={() => {
                      const fallback = tab === 'tv' ? 'movie' : 'tv';
                      setTab(fallback);
                    }}
                  >
                    Search {tab === 'tv' ? 'movies' : 'TV shows'} instead
                  </button>
                </div>
              }
            />
          ) : (
            <>
              <div
                className="media-grid"
                onClick={() => addRecentSearch(debouncedQuery)}
                role="presentation"
              >
                {list.items.map((media) => (
                  <MediaCard key={`${media.mediaType}-${media.id}`} media={media} />
                ))}
              </div>
              <div className="load-more" ref={sentinel}>
                {list.loadingMore && <span className="spinner" />}
                {list.error && (
                  <button type="button" className="button glass" onClick={list.loadMore}>
                    Try loading more again
                  </button>
                )}
                {!list.hasMore && !list.loadingMore && !list.error && (
                  <span className="end-note">That&apos;s everything we found.</span>
                )}
              </div>
            </>
          )}
        </>
      )}

      <footer className="page-footer">
        <span>Search powered by TMDB</span>
      </footer>
    </div>
  );
}
