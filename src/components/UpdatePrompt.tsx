import { useEffect, useState } from 'react';
import { ArrowUpRight, Download, RefreshCw, X } from './Icons';
import { hf } from '../lib/bridge';
import { useApp } from '../state/AppState';
import {
  UPDATE_DISMISSED_KEY,
  appVersion,
  checkForUpdate,
  type UpdateInfo,
} from '../lib/updates';

function rememberDismissed(version: string) {
  try {
    localStorage.setItem(UPDATE_DISMISSED_KEY, version);
  } catch {
    // Storage can be unavailable in private modes; the sheet just reappears.
  }
}

/** Bottom sheet listing the changelog and the download link for a release. */
export function UpdateSheet({ info, onClose }: { info: UpdateInfo; onClose: () => void }) {
  const { toast } = useApp();
  const current = appVersion();

  const download = () => {
    const target = info.apkUrl || info.pageUrl;
    void hf.openExternal(target);
    toast('Download started in your browser', 'success');
    onClose();
  };

  // Closing without updating silences this version until the next release.
  const dismiss = () => {
    rememberDismissed(info.version);
    onClose();
  };

  return (
    <div
      className="modal-backdrop update-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-title"
      onClick={dismiss}
    >
      <div className="update-sheet" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="icon-button update-close" aria-label="Close" onClick={dismiss}>
          <X size={18} />
        </button>

        <span className="update-badge">
          <Download size={13} /> Update available
        </span>
        <h2 id="update-title">Flickora v{info.version}</h2>
        <p className="update-sub">
          You are on v{current}. Here is what changed
          {info.publishedAt ? ` on ${new Date(info.publishedAt).toLocaleDateString()}` : ''}:
        </p>

        <ul className="update-notes">
          {info.notes.length ? (
            info.notes.map((line, index) => <li key={index}>{line}</li>)
          ) : (
            <li>Bug fixes and performance improvements.</li>
          )}
        </ul>

        <p className="update-hint">
          The APK opens in your browser. Tap the downloaded file and choose Install — your wishlist
          and watch history stay on the device.
        </p>

        <div className="update-actions">
          <button type="button" className="button primary" onClick={download}>
            <Download size={16} /> Download update
          </button>
          <button
            type="button"
            className="button glass"
            onClick={() => void hf.openExternal(info.pageUrl)}
          >
            <ArrowUpRight size={15} /> Release notes
          </button>
          <button type="button" className="button ghost" onClick={dismiss}>
            Later
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Checks GitHub Releases once per launch, in the background, and presents the
 * changelog if a newer build exists. Dismissing a version silences it until the
 * next release, so the prompt never nags.
 */
export function UpdatePrompt() {
  const { ready } = useApp();
  const [info, setInfo] = useState<UpdateInfo | null>(null);

  useEffect(() => {
    if (!ready) return undefined;
    let cancelled = false;
    // Let the splash and the first paint settle before the network call.
    const timer = window.setTimeout(() => {
      void checkForUpdate().then((found) => {
        if (cancelled || !found) return;
        try {
          if (localStorage.getItem(UPDATE_DISMISSED_KEY) === found.version) return;
        } catch {
          // No storage: show it.
        }
        setInfo(found);
      });
    }, 4200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [ready]);

  if (!info) return null;
  return <UpdateSheet info={info} onClose={() => setInfo(null)} />;
}

/** Manual check used by Settings → About. */
export function useUpdateCheck() {
  const { toast } = useApp();
  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState<UpdateInfo | null>(null);

  const run = async () => {
    if (checking) return;
    setChecking(true);
    const found = await checkForUpdate();
    setChecking(false);
    if (found) {
      setAvailable(found);
      return;
    }
    toast(`You are on the latest version (v${appVersion()})`, 'info');
  };

  return {
    checking,
    available,
    run,
    close: () => setAvailable(null),
  };
}

/** Small inline row for Settings: version + manual check. */
export function UpdateCheckRow() {
  const { checking, available, run, close } = useUpdateCheck();
  return (
    <>
      <button type="button" className="link-row with-icon" onClick={() => void run()} disabled={checking}>
        <RefreshCw size={15} className={checking ? 'spin' : undefined} />
        {checking ? 'Checking for updates…' : `Check for updates · v${appVersion()}`}
      </button>
      {available && <UpdateSheet info={available} onClose={close} />}
    </>
  );
}
