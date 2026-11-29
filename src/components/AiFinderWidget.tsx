import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Sparkles, X } from 'lucide-react';
import { MediaCard } from './MediaCard';
import { LottieView } from './LottieView';
import loaderLottie from '../assets/loader-lottie.json';
import { findMoviesByDescription, isAiEnabled } from '../lib/ai';
import { searchMedia } from '../lib/tmdb';
import type { MediaSummary } from '../lib/types';

const AI_QUICK_PROMPTS = [
  { label: 'Neon detective', text: 'a detective in a rainy neon city who loses his memory' },
  { label: 'Space survival', text: 'a crew fighting to survive on a derelict spaceship' },
  { label: 'Mind-bending thriller', text: 'a psychological thriller with a shocking twist ending' },
];

const FAB_SIZE = 54;
const EDGE_PAD = 12;

export function AiFinderWidget() {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<MediaSummary[] | null>(null);
  const [notice, setNotice] = useState('');

  // Position anchored from top-left so dragging across the viewport is smooth and bounded.
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 390;
    const h = typeof window !== 'undefined' ? window.innerHeight : 844;
    return { x: w - FAB_SIZE - 14, y: h - FAB_SIZE - 112 };
  });
  const [dragging, setDragging] = useState(false);
  const movedRef = useRef(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      if (!d.moved && Math.hypot(dx, dy) > 12) {
        d.moved = true;
        movedRef.current = true;
        setDragging(true);
      }
      if (!d.moved) return;
      const maxX = Math.max(EDGE_PAD, window.innerWidth - FAB_SIZE - EDGE_PAD);
      const maxY = Math.max(64, window.innerHeight - FAB_SIZE - 96);
      setPos({
        x: Math.min(maxX, Math.max(EDGE_PAD, d.origX + dx)),
        y: Math.min(maxY, Math.max(64, d.origY + dy)),
      });
    };
    const onUp = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      setDragging(false);
      // Reset movedRef on next tick so an immediately following click event sees it,
      // while future taps are never blocked.
      window.setTimeout(() => {
        movedRef.current = false;
      }, 60);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  useEffect(() => {
    const clamp = () => {
      const maxX = Math.max(EDGE_PAD, window.innerWidth - FAB_SIZE - EDGE_PAD);
      const maxY = Math.max(64, window.innerHeight - FAB_SIZE - 96);
      setPos((p) => ({
        x: Math.min(maxX, Math.max(EDGE_PAD, p.x)),
        y: Math.min(maxY, Math.max(64, p.y)),
      }));
    };
    window.addEventListener('resize', clamp);
    return () => window.removeEventListener('resize', clamp);
  }, []);

  // Close the modal automatically on route change (e.g., when tapping a result card).
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  // Search page already embeds the full AI Movie Finder section.
  if (location.pathname === '/search') return null;

  const runAi = async () => {
    const trimmed = description.trim();
    if (trimmed.length < 8) {
      setNotice('Describe a movie in at least a few words.');
      return;
    }
    if (!isAiEnabled()) {
      setNotice('AI movie finder is not configured on this device.');
      return;
    }

    setBusy(true);
    setNotice('');
    setResults(null);
    try {
      const { titles, declined } = await findMoviesByDescription(trimmed);
      if (declined || !titles.length) {
        setNotice('Describe the kind of movie you want to watch.');
        setResults([]);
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
        (item, idx): item is MediaSummary =>
          Boolean(item) && resolved.findIndex((other) => other?.id === item?.id) === idx,
      );
      setResults(unique);
      if (!unique.length) {
        setNotice('No matches found. Try describing a better-known movie.');
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'AI service is unavailable right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className={`ai-fab${dragging ? ' dragging' : ''}`}
        aria-label="Open AI Movie Finder"
        style={{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` }}
        onPointerDown={(e) => {
          movedRef.current = false;
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: pos.x,
            origY: pos.y,
            moved: false,
          };
        }}
        onClick={() => {
          if (!movedRef.current) {
            setOpen(true);
          }
        }}
      >
        <span className="ai-fab-ring" aria-hidden="true" />
        <Sparkles size={20} />
      </button>

      {open && (
        <div
          className="modal-backdrop ai-fab-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-fab-modal-title"
          onClick={() => setOpen(false)}
        >
          <div className="ai-fab-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ai-fab-modal-head">
              <div className="ai-find-head" style={{ marginBottom: 0 }}>
                <span className="ai-find-icon">
                  <Sparkles size={17} />
                </span>
                <div className="ai-find-copy">
                  <div className="ai-find-title-row">
                    <h2 id="ai-fab-modal-title">AI Movie Finder</h2>
                    <span className="ai-find-badge">AI</span>
                  </div>
                  <p>Describe a plot, vibe, or scene you remember.</p>
                </div>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close AI Movie Finder"
                onClick={() => setOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form
              className="ai-find-form"
              onSubmit={(e) => {
                e.preventDefault();
                void runAi();
              }}
            >
              <div className="ai-find-input-wrap">
                <textarea
                  rows={2}
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. a heist inside a dream, or a quiet sci-fi on Mars"
                />
                <span className="ai-find-count">{description.length}/500</span>
              </div>
              <div className="ai-find-actions">
                <div className="ai-find-suggestions">
                  {AI_QUICK_PROMPTS.map((ex) => (
                    <button
                      key={ex.label}
                      type="button"
                      className="ai-find-suggestion"
                      onClick={() => setDescription(ex.text)}
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
                <button type="submit" className="button primary" disabled={busy}>
                  {busy ? (
                    <>
                      <LottieView animationData={loaderLottie} size={20} /> Finding…
                    </>
                  ) : (
                    <>
                      <Sparkles size={15} /> Find
                    </>
                  )}
                </button>
              </div>
            </form>

            {notice && (
              <p className="ai-find-notice" role="status">
                {notice}
              </p>
            )}

            {results && results.length > 0 && (
              <div className="media-grid compact ai-find-results">
                {results.map((item) => (
                  <MediaCard key={`fab-${item.id}`} media={item} showMeta={false} />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
