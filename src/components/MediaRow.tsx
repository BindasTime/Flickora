import { ChevronLeft, ChevronRight } from './Icons';
import { useRef, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import type { MediaSummary } from '../lib/types';
import { useApp } from '../state/AppState';
import { MediaCard } from './MediaCard';
import { CardSkeleton } from './Skeletons';

interface MediaRowProps {
  title: string;
  items: MediaSummary[];
  loading?: boolean;
  seeAllTo?: string;
  ranked?: boolean;
  subtitle?: string;
  rankStart?: number;
  /** Reason text keyed by `${mediaType}-${id}` for suggestion shelves. */
  reasons?: Record<string, string>;
}

export function MediaRow({ title, items, loading, seeAllTo, ranked, subtitle, rankStart = 1, reasons }: MediaRowProps) {
  const { settings } = useApp();
  const scroller = useRef<HTMLDivElement | null>(null);

  const scroll = (direction: number) => {
    const node = scroller.current;
    if (!node) return;
    node.scrollBy({
      left: direction * Math.max(420, node.clientWidth * 0.8),
      behavior: settings.reduceMotion ? 'auto' : 'smooth',
    });
  };

  return (
    <section className="row">
      <div className="row-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <div className="row-head-actions">
          {seeAllTo && (
            <Link className="see-all" to={seeAllTo}>
              See all <ChevronRight size={14} />
            </Link>
          )}
          <div className="row-arrows">
            <button type="button" aria-label="Scroll left" onClick={() => scroll(-1)}>
              <ChevronLeft size={18} />
            </button>
            <button type="button" aria-label="Scroll right" onClick={() => scroll(1)}>
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

      <div className="row-scroller" ref={scroller}>
        {loading
          ? Array.from({ length: 7 }).map((_, index) => <CardSkeleton key={index} />)
          : items.map((item, index) => (
              <MediaCard
                key={`${item.mediaType}-${item.id}`}
                media={item}
                rank={ranked ? rankStart + index : undefined}
                className={ranked ? 'ranked hf-card-reveal' : 'hf-card-reveal'}
                reason={reasons?.[`${item.mediaType}-${item.id}`]}
                style={{ '--stagger': Math.min(index, 8) } as CSSProperties}
              />
            ))}
        {!loading && items.length === 0 && (
          <div className="row-empty">Nothing here yet — check back soon.</div>
        )}
      </div>
    </section>
  );
}
