/**
 * Tiny fuzzy matcher for title search.
 *
 * TMDB's own search is close to exact: a misspelled title usually comes back
 * empty. Ranking a local pool with edit distance closes that gap, so "incepton"
 * still finds Inception.
 */

/** Lowercase, strip accents and punctuation, collapse whitespace. */
export function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current: number[] = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost);
    }
    previous = current;
  }
  return previous[b.length];
}

function ratio(query: string, candidate: string): number {
  const longest = Math.max(query.length, candidate.length);
  if (!longest) return 0;
  return Math.max(0, 1 - editDistance(query, candidate) / longest);
}

/**
 * Confidence that `title` is what the user meant by `query`, 0..1.
 * Prefix and containment beat raw distance, so a correct partial title is never
 * out-ranked by a lucky typo.
 */
export function titleScore(query: string, title: string): number {
  const q = normalizeName(query);
  const t = normalizeName(title);
  if (!q || !t) return 0;
  if (q === t) return 1;
  if (t.startsWith(q)) return 0.94;
  if (t.includes(q)) return 0.88;

  const titleWords = t.split(' ');
  if (titleWords.some((word) => word.startsWith(q))) return 0.86;

  const queryWords = q.split(' ');
  if (queryWords.length > 1 && titleWords.some((word) => queryWords[0].length > 2 && word.startsWith(queryWords[0]))) {
    return 0.78;
  }

  // Typo distance against the whole title and against every word window, so
  // "dark night rise" can still land on "The Dark Knight Rises".
  let best = ratio(q, t);
  for (let start = 0; start < titleWords.length; start += 1) {
    for (let end = start; end < titleWords.length; end += 1) {
      const chunk = titleWords.slice(start, end + 1).join(' ');
      if (chunk.length < 3) continue;
      best = Math.max(best, ratio(q, chunk));
    }
  }
  return best;
}

export interface Ranked<T> {
  item: T;
  score: number;
}

/** Best `limit` matches from a local pool, strongest first. */
export function rankTitles<T>(
  query: string,
  items: T[],
  getTitle: (item: T) => string,
  limit = 6,
  minScore = 0.6,
): Ranked<T>[] {
  const scored: Ranked<T>[] = [];
  for (const item of items) {
    const score = titleScore(query, getTitle(item));
    if (score >= minScore) scored.push({ item, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

/** Suggests a corrected title only when the match is clearly a near miss. */
export function didYouMean<T>(
  query: string,
  items: T[],
  getTitle: (item: T) => string,
  minScore = 0.72,
): Ranked<T> | null {
  const [best] = rankTitles(query, items, getTitle, 1, minScore);
  if (!best) return null;
  return normalizeName(getTitle(best.item)) === normalizeName(query) ? null : best;
}
