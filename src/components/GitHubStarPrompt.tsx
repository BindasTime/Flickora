import { useEffect, useState } from 'react';
import { Heart, Star, X } from 'lucide-react';
import { hf } from '../lib/bridge';
import { useApp } from '../state/AppState';

const GITHUB_REPO_URL = 'https://github.com/BindasTime/Flickora';
const STARRED_KEY = 'flickora.starPrompt.starred';
const LAST_SHOWN_KEY = 'flickora.starPrompt.lastShown';

function todayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shouldShowToday(): boolean {
  try {
    if (localStorage.getItem(STARRED_KEY) === '1') return false;
    return localStorage.getItem(LAST_SHOWN_KEY) !== todayKey();
  } catch {
    return false;
  }
}

export function GitHubStarPrompt() {
  const { ready } = useApp();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!ready || !shouldShowToday()) return undefined;
    // Wait for the intro splash to finish before presenting the daily prompt.
    const timer = window.setTimeout(() => {
      if (shouldShowToday()) setOpen(true);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [ready]);

  if (!open) return null;

  const dismissForToday = () => {
    try {
      localStorage.setItem(LAST_SHOWN_KEY, todayKey());
    } catch {}
    setOpen(false);
  };

  const openGitHubToStar = () => {
    try {
      localStorage.setItem(STARRED_KEY, '1');
      localStorage.setItem(LAST_SHOWN_KEY, todayKey());
    } catch {}
    setOpen(false);
    void hf.openExternal(GITHUB_REPO_URL);
  };

  return (
    <div
      className="modal-backdrop star-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="star-modal-title"
      onClick={dismissForToday}
    >
      <div className="star-modal" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="icon-button star-modal-close"
          aria-label="Close"
          onClick={dismissForToday}
        >
          <X size={18} />
        </button>

        <div className="star-modal-badge" aria-hidden="true">
          <Star size={24} fill="currentColor" />
        </div>

        <h2 id="star-modal-title">Enjoying Flickora?</h2>

        <p className="star-modal-note">
          I build Flickora in my late nights with pure love for cinema — no paywalls, no clutter,
          just a clean home for movies and shows. If this app has made even one evening better for
          you, a single Star on GitHub means the world and keeps me going.
        </p>

        <div className="star-modal-sig">
          <Heart size={13} fill="currentColor" /> Built with care by an indie developer
        </div>

        <div className="star-modal-actions">
          <button type="button" className="button primary star-modal-cta" onClick={openGitHubToStar}>
            <Star size={16} fill="currentColor" /> Star on GitHub &amp; Support
          </button>
          <button type="button" className="button glass" onClick={dismissForToday}>
            Maybe later
          </button>
        </div>
      </div>
    </div>
  );
}
