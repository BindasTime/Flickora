import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Info, Play, Star } from './Icons';
import type { MediaSummary } from '../lib/types';
import { posterUrl } from '../lib/tmdb';
import { formatScore, yearOf } from '../lib/format';

interface MediaCardProps {
  media: MediaSummary;
  rank?: number;
  className?: string;
  showMeta?: boolean;
  style?: CSSProperties;
  /** Why this title is being suggested, shown under the caption. */
  reason?: string;
}

function ratingClass(score: number) {
  if (score >= 8) return 'great';
  if (score >= 6.5) return 'good';
  if (score > 0) return 'ok';
  return 'none';
}

export function MediaCard({ media, rank, className = '', showMeta = true, style, reason }: MediaCardProps) {
  const navigate = useNavigate();
  const [broken, setBroken] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const poster = posterUrl(media.posterPath, 'w500');
  const year = yearOf(media.releaseDate);
  const meta = [year, media.mediaType === 'tv' ? 'Series' : null].filter(Boolean).join(' · ');

  useEffect(() => {
    setBroken(false);
    setLoaded(Boolean(imgRef.current?.complete));
  }, [poster]);

  const play = () => {
    if (media.mediaType === 'movie') navigate(`/watch/movie/${media.id}?title=${encodeURIComponent(media.title)}`);
    else navigate(`/title/tv/${media.id}?play=1`);
  };

  return (
    <article className={`media-card ${className}`} style={style}>
      <Link
        to={`/title/${media.mediaType}/${media.id}`}
        className="media-card-poster"
        aria-label={`${media.title}${year ? ` (${year})` : ''}`}
      >
        {poster && !broken ? (
          <img
            ref={imgRef}
            className={`hf-fade-img${loaded ? ' loaded' : ''}`}
            src={poster}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            onLoad={() => setLoaded(true)}
            onError={() => setBroken(true)}
          />
        ) : (
          <div className="poster-fallback">
            <span>{media.title.slice(0, 2).toUpperCase()}</span>
          </div>
        )}

        <div className="poster-sheen" />

        {media.voteAverage > 0 && (
          <span className={`rating-chip ${ratingClass(media.voteAverage)}`}>
            <Star size={10} fill="currentColor" /> {formatScore(media.voteAverage)}
          </span>
        )}

        <div className="poster-actions">
          <button
            type="button"
            className="icon-button solid"
            aria-label={`Play ${media.title}`}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              play();
            }}
          >
            <Play size={16} fill="currentColor" />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={`Details for ${media.title}`}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              navigate(`/title/${media.mediaType}/${media.id}`);
            }}
          >
            <Info size={15} />
          </button>
        </div>
      </Link>

      {rank !== undefined && (
        <span className="rank-badge" aria-label={`Rank ${rank}`}>
          <span>{rank}</span>
        </span>
      )}

      {showMeta && (
        <div className="poster-caption">
          <span className="poster-title">{media.title}</span>
          <span className="poster-meta">{meta}</span>
          {reason && <span className="poster-reason">{reason}</span>}
        </div>
      )}
    </article>
  );
}
