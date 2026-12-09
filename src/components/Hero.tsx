import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, Play, Star } from './Icons';
import type { MediaSummary } from '../lib/types';
import { backdropUrl, posterUrl } from '../lib/tmdb';
import { formatScore, yearOf } from '../lib/format';
import { useApp } from '../state/AppState';

/**
 * Computes shortest signed circular distance from `active` to `target`
 * so the 3D Cover Flow stage wraps seamlessly across slides.
 */
function circularOffset(target: number, active: number, total: number): number {
  if (total <= 1) return 0;
  let diff = (target - active) % total;
  if (diff > total / 2) diff -= total;
  if (diff < -total / 2) diff += total;
  return diff;
}

const DRAG_STEP_PX = 165;

export function Hero({
  items,
  loading,
  eyebrow,
}: {
  items: MediaSummary[];
  loading?: boolean;
  eyebrow?: string;
}) {
  const navigate = useNavigate();
  const { settings, toggleWishlist, isWishlisted } = useApp();
  const slides = useMemo(
    () => items.filter((item) => item.backdropPath || item.posterPath).slice(0, 10),
    [items],
  );
  const [index, setIndex] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const pointerStart = useRef<{ x: number; y: number; time: number; locked: 'x' | 'y' | null } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    setIndex(0);
    setDragOffset(0);
  }, [slides.length]);

  const move = (direction: number) => {
    if (slides.length < 2) return;
    setIndex((current) => (current + direction + slides.length) % slides.length);
  };

  useEffect(() => {
    if (settings.reduceMotion || slides.length < 2 || isDragging) {
      return undefined;
    }
    // Depending on `index` restarts the timer after a manual swipe so a slide
    // never disappears a fraction of a second after the user selects it.
    const timer = window.setInterval(() => move(1), 5000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.reduceMotion, slides.length, index, isDragging]);

  if (loading) {
    return (
      <section className="hero hero-loading">
        <div className="hero-skeleton shimmer" />
      </section>
    );
  }

  if (!slides.length) return null;
  const activeIndex = Math.min(index, slides.length - 1);
  const media = slides[activeIndex];
  const year = yearOf(media.releaseDate);
  const wished = isWishlisted(media.mediaType, media.id);
  const match = media.voteAverage > 0 ? Math.round(media.voteAverage * 10) : 0;

  const play = () => {
    if (media.mediaType === 'movie') {
      navigate(`/watch/movie/${media.id}?title=${encodeURIComponent(media.title)}`);
    } else {
      navigate(`/watch/tv/${media.id}?season=1&episode=1&title=${encodeURIComponent(media.title)}`);
    }
  };

  const openDetails = (target: MediaSummary) => {
    navigate(`/title/${target.mediaType}/${target.id}`);
  };

  const dragProgress = isDragging ? Math.max(-1.25, Math.min(1.25, dragOffset / DRAG_STEP_PX)) : 0;

  const beginDrag = (x: number, y: number) => {
    pointerStart.current = { x, y, time: Date.now(), locked: null };
    suppressClickRef.current = false;
  };

  const updateDrag = (x: number, y: number) => {
    const start = pointerStart.current;
    if (!start || slides.length < 2) return;
    const dx = x - start.x;
    const dy = y - start.y;
    if (!start.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      start.locked = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
    }
    if (start.locked === 'x') {
      if (Math.abs(dx) > 10) suppressClickRef.current = true;
      setIsDragging(true);
      setDragOffset(dx);
    }
  };

  const endDrag = (x: number) => {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start) return;
    const dx = x - start.x;
    const elapsed = Math.max(1, Date.now() - start.time);
    const velocity = Math.abs(dx) / elapsed;
    if (start.locked === 'x' && (Math.abs(dx) > 42 || (velocity > 0.35 && Math.abs(dx) > 18))) {
      move(dx < 0 ? 1 : -1);
    }
    setIsDragging(false);
    setDragOffset(0);
  };

  return (
    <div className="hero-card-container">
      <section className="hero hero-spotlight">
        <div className="hero-backdrops" aria-hidden="true">
          {slides.map((slide, slideIndex) => (
            <div
              key={slide.id}
              className={`hero-backdrop${slideIndex === activeIndex ? ' visible' : ''}`}
              style={{
                backgroundImage: `url(${backdropUrl(slide.backdropPath || slide.posterPath, 'w1280')})`,
              }}
            />
          ))}
        </div>
        <div className="hero-vignette" />

        <div
          className={`hero-coverflow-stage${isDragging ? ' dragging' : ''}${settings.reduceMotion ? ' reduced-motion' : ''}`}
          onTouchStart={(event) => {
            const touch = event.touches[0];
            if (touch) beginDrag(touch.clientX, touch.clientY);
          }}
          onTouchMove={(event) => {
            const touch = event.touches[0];
            if (touch) updateDrag(touch.clientX, touch.clientY);
          }}
          onTouchEnd={(event) => {
            const touch = event.changedTouches[0];
            if (touch) endDrag(touch.clientX);
          }}
          onTouchCancel={() => {
            pointerStart.current = null;
            setIsDragging(false);
            setDragOffset(0);
          }}
          onMouseDown={(event) => {
            if (event.button !== 0) return;
            beginDrag(event.clientX, event.clientY);
          }}
          onMouseMove={(event) => {
            if (!pointerStart.current) return;
            updateDrag(event.clientX, event.clientY);
          }}
          onMouseUp={(event) => {
            endDrag(event.clientX);
          }}
          onMouseLeave={(event) => {
            if (pointerStart.current) endDrag(event.clientX);
          }}
        >
          {slides.map((slide, slideIndex) => {
            const baseOffset = circularOffset(slideIndex, activeIndex, slides.length);
            const offset = baseOffset + dragProgress;
            const absOffset = Math.abs(offset);
            const isCenter = slideIndex === activeIndex && !isDragging;
            const translateX = offset * 124;
            const translateZ = -Math.min(absOffset, 2.2) * 115;
            const rotateY = Math.max(-36, Math.min(36, -offset * 24));
            const scale = Math.max(0.68, 1 - absOffset * 0.17);
            const opacity = absOffset > 2.2 ? 0 : Math.max(0.32, 1 - absOffset * 0.34);
            const zIndex = 20 - Math.round(absOffset * 5);
            const innerParallax = Math.max(-20, Math.min(20, -offset * 14));
            const poster = posterUrl(slide.posterPath, 'w500') || backdropUrl(slide.backdropPath, 'w780');

            return (
              <button
                key={slide.id}
                type="button"
                className={`hero-coverflow-card${isCenter ? ' active' : ''}`}
                aria-label={`${slide.title}${isCenter ? ' — View details' : ' — Select slide'}`}
                aria-current={slideIndex === activeIndex ? 'true' : undefined}
                style={{
                  zIndex,
                  opacity,
                  transform: settings.reduceMotion
                    ? `translate3d(${baseOffset * 120}px, 0, 0) scale(${slideIndex === activeIndex ? 1 : 0.82})`
                    : `translate3d(${translateX}px, 0, ${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                }}
                onClick={() => {
                  if (suppressClickRef.current) return;
                  if (slideIndex === activeIndex) {
                    openDetails(slide);
                  } else {
                    setIndex(slideIndex);
                  }
                }}
              >
                {poster && (
                  <img
                    src={poster}
                    alt={slide.title}
                    draggable={false}
                    style={{
                      transform: settings.reduceMotion
                        ? undefined
                        : `translate3d(${innerParallax}px, 0, 0) scale(1.08)`,
                    }}
                  />
                )}
                <span className="hero-coverflow-sheen" aria-hidden="true" />
              </button>
            );
          })}
        </div>

        <div className="hero-content hero-details-panel" key={media.id}>
          {/* The artwork carries the spotlight; the title stays for the outline
              and for screen readers without adding type to the poster wall. */}
          <h1 className="sr-only">{media.title}</h1>
          {eyebrow && <span className="hero-eyebrow">{eyebrow}</span>}
          <div className="hero-meta">
            {match > 0 && <span className="match">{match}% Match</span>}
            {year && <span>{year}</span>}
            <span className="hero-chip">{media.mediaType === 'movie' ? 'Movie' : 'Series'}</span>
            {media.voteAverage > 0 && (
              <span className="hero-chip rating">
                <Star size={11} fill="currentColor" /> {formatScore(media.voteAverage)}
              </span>
            )}
          </div>
          <div className="hero-actions">
            <button type="button" className="button hero-watch-btn" onClick={play}>
              <Play size={18} fill="currentColor" /> Play
            </button>
            <button
              type="button"
              className={`button hero-list-btn${wished ? ' active' : ''}`}
              onClick={() => toggleWishlist(media)}
            >
              <Bookmark size={17} fill={wished ? 'currentColor' : 'none'} />
              {wished ? 'In My List' : 'My List'}
            </button>
          </div>
        </div>

        <div className="hero-dots" role="tablist" aria-label="Featured titles">
          {slides.map((slide, slideIndex) => (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={slideIndex === activeIndex}
              aria-label={slide.title}
              className={slideIndex === activeIndex ? 'active' : ''}
              onClick={() => setIndex(slideIndex)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
