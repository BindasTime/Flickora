import { discoverTitles, fetchDetails, genreName, languageLabel } from './tmdb';
import type { MediaSummary, ProgressItem } from './types';

export interface TastePick {
  media: MediaSummary;
  /** Short, human sentence explaining why this title is on the shelf. */
  reason: string;
}

export interface TasteInput {
  progress: ProgressItem[];
  /** ISO 639-1 codes chosen in the taste sheet. */
  languages: string[];
  /** TMDB genre ids chosen in the taste sheet. */
  genres: number[];
  limit?: number;
}

/**
 * Builds the "Picked for you" shelf from two signals: the last few titles the
 * viewer actually played (TMDB recommendations), and the languages/genres they
 * picked during setup. Every entry carries the reason it is being suggested.
 *
 * Titles in a language the viewer did not pick only survive when they are
 * genuinely popular, so a stray recommendation cannot flood the shelf.
 */
export async function buildTastePicks({
  progress,
  languages,
  genres,
  limit = 14,
}: TasteInput): Promise<TastePick[]> {
  const picks: TastePick[] = [];
  const seen = new Set<string>();
  const watched = new Set(progress.map((item) => `${item.mediaType}-${item.id}`));

  const seeds = [...progress].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 2);
  const settled = await Promise.allSettled(
    seeds.map((seed) => fetchDetails(seed.mediaType, seed.id)),
  );
  const details = settled.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));

  // Languages the viewer picked, plus the languages of what they actually
  // watched — both say "this is mine" for the popularity cut-off below.
  const allowedLanguages = [
    ...new Set(
      [...languages, ...details.map((detail) => detail.originalLanguage)].filter(Boolean),
    ),
  ];

  const push = (media: MediaSummary, reason: string) => {
    if (picks.length >= limit) return;
    const key = `${media.mediaType}-${media.id}`;
    if (seen.has(key) || watched.has(key)) return;
    if (!media.posterPath) return;
    // Other languages are allowed only when the title is very popular.
    if (
      allowedLanguages.length &&
      !allowedLanguages.includes(media.originalLanguage) &&
      media.voteCount < 500
    ) {
      return;
    }
    seen.add(key);
    picks.push({ media, reason });
  };

  for (const detail of details) {
    for (const recommendation of detail.recommendations.slice(0, 8)) {
      push(recommendation, `Because you watched ${detail.title}`);
    }
  }

  // Genre signal: what was actually watched first, then the explicit choices.
  const genreWeight = new Map<number, number>();
  const genreNames = new Map<number, string>();
  for (const detail of details) {
    for (const genre of detail.genres) {
      genreWeight.set(genre.id, (genreWeight.get(genre.id) || 0) + 1);
      if (!genreNames.has(genre.id)) genreNames.set(genre.id, genre.name);
    }
  }
  const genreOrder = [...genreWeight.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
  for (const genre of genres) {
    if (!genreOrder.includes(genre)) genreOrder.push(genre);
  }

  const discoverWithFallback = async (type: 'movie' | 'tv', genreId: number) => {
    const preferred = allowedLanguages.slice(0, 2);
    for (const language of [...preferred, '']) {
      try {
        const page = await discoverTitles(type, 'discover', {
          genreId,
          originalLanguage: language || undefined,
        });
        const items = page.items.filter((item) => item.posterPath);
        if (items.length) return items;
      } catch {
        // Try the next language, then the unfiltered query.
      }
    }
    return [] as MediaSummary[];
  };

  for (const genreId of genreOrder.slice(0, 2)) {
    if (picks.length >= limit) break;
    const moviePage = await discoverWithFallback('movie', genreId);
    for (const item of moviePage.slice(0, 6)) {
      push(item, `Because you like ${genreNames.get(genreId) || genreName(genreId)}`);
    }
  }

  for (const language of allowedLanguages.slice(0, 2)) {
    if (picks.length >= limit) break;
    try {
      const page = await discoverTitles('movie', 'discover', { originalLanguage: language });
      for (const item of page.items.filter((entry) => entry.voteCount >= 300).slice(0, 5)) {
        push(item, `Popular in ${languageLabel(language)}`);
      }
    } catch {
      // Offline: the recommendations above already make a usable shelf.
    }
  }

  return picks.slice(0, limit);
}
