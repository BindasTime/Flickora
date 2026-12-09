import { useEffect, useState } from 'react';
import { Check, Copy, Heart, X } from './Icons';
import { hf } from '../lib/bridge';
import { useApp } from '../state/AppState';
import {
  BTC_ADDRESS,
  DEVELOPER_NOTE,
  DEVELOPER_NOTE_SIGNATURE,
  copyBtcAddress,
} from '../lib/donate';

const LAST_SHOWN_KEY = 'flickora.donatePrompt.lastShown';

/** Local calendar-day key (YYYY-MM-DD), so the prompt appears at most once a day. */
function todayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shouldShowToday(): boolean {
  try {
    return localStorage.getItem(LAST_SHOWN_KEY) !== todayKey();
  } catch {
    return false;
  }
}

function rememberShownToday() {
  try {
    localStorage.setItem(LAST_SHOWN_KEY, todayKey());
  } catch {
    // Private mode: the prompt simply shows again tomorrow.
  }
}

/**
 * Daily Bitcoin donation prompt. Shown at most once per calendar day (never
 * repeatedly within a session), a little after launch so the splash and the
 * first paint settle. Dismissing, copying the address, or donating all count
 * as "shown today".
 */
export function DonatePrompt() {
  const { ready, toast } = useApp();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!ready || !shouldShowToday()) return undefined;
    const timer = window.setTimeout(() => {
      if (shouldShowToday()) setOpen(true);
    }, 9000);
    return () => window.clearTimeout(timer);
  }, [ready]);

  if (!open) return null;

  const dismiss = () => {
    rememberShownToday();
    setOpen(false);
  };

  const copyAddress = async () => {
    const ok = await copyBtcAddress();
    if (ok) {
      setCopied(true);
      toast('Bitcoin address copied — thank you!', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      toast('Copy this address: ' + BTC_ADDRESS, 'info');
    }
  };

  const donate = () => {
    rememberShownToday();
    setOpen(false);
    void hf.openExternal(`bitcoin:${BTC_ADDRESS}`);
  };

  return (
    <div
      className="modal-backdrop star-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="donate-modal-title"
      onClick={dismiss}
    >
      <div className="star-modal donate-modal" onClick={(event) => event.stopPropagation()}>
        <button
          type="button"
          className="icon-button star-modal-close"
          aria-label="Close"
          onClick={dismiss}
        >
          <X size={18} />
        </button>

        <div className="star-modal-badge donate-badge" aria-hidden="true">
          <Heart size={24} fill="currentColor" />
        </div>

        <h2 id="donate-modal-title">Keep Flickora alive</h2>

        <p className="star-modal-note">{DEVELOPER_NOTE}</p>
        <p className="donate-signature">{DEVELOPER_NOTE_SIGNATURE}</p>

        <div className="donate-address-box">
          <span className="donate-address-label">Bitcoin (BTC)</span>
          <code className="donate-address">{BTC_ADDRESS}</code>
          <button type="button" className="button glass small" onClick={() => void copyAddress()}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied!' : 'Copy address'}
          </button>
        </div>

        <div className="star-modal-actions">
          <button type="button" className="button primary star-modal-cta" onClick={donate}>
            <Heart size={16} fill="currentColor" /> Donate Bitcoin
          </button>
          <button type="button" className="button glass" onClick={dismiss}>
            Maybe tomorrow
          </button>
        </div>

        <p className="donate-footnote">
          This gentle reminder appears once a day, never more. Thank you for keeping Flickora free
          for everyone.
        </p>
      </div>
    </div>
  );
}
