/**
 * Release checks against the project's GitHub Releases.
 *
 * The app never downloads anything on its own: a check only produces the
 * changelog and the APK link, and the viewer decides whether to update now or
 * later. Checks are silent when offline, rate limited, or JSON is unreadable.
 */

const RELEASES_API = 'https://api.github.com/repos/BindasTime/Flickora/releases/latest';
const REQUEST_TIMEOUT = 9000;

export const UPDATE_DISMISSED_KEY = 'flickora.update.dismissedVersion';

export interface UpdateInfo {
  /** Version as published, without the leading `v` (e.g. "2.2.0"). */
  version: string;
  tag: string;
  /** Plain-text summary of the release notes. */
  notes: string[];
  apkUrl: string | null;
  pageUrl: string;
  publishedAt: string;
}

export function appVersion(): string {
  try {
    return typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
  } catch {
    return '0.0.0';
  }
}

function versionParts(raw: string): number[] {
  return raw
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map((part) => Number.parseInt(part, 10))
    .map((part) => (Number.isFinite(part) ? part : 0));
}

/** True when `candidate` is a later release than `current`. */
export function isNewerVersion(candidate: string, current: string): boolean {
  const a = versionParts(candidate);
  const b = versionParts(current);
  const length = Math.max(a.length, b.length, 3);
  for (let index = 0; index < length; index += 1) {
    const left = a[index] || 0;
    const right = b[index] || 0;
    if (left !== right) return left > right;
  }
  return false;
}

/** Markdown release notes -> a short, readable list of lines. */
function cleanNotes(raw: string): string[] {
  return String(raw || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .split('\n')
    .map((line) =>
      line
        .replace(/^#{1,6}\s*/, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/^\s*[-*]\s+/, '')
        .trim(),
    )
    .filter((line) => line.length > 0 && !/^v?\d+\.\d+\.\d+\s*$/.test(line))
    .slice(0, 12);
}

export async function checkForUpdate(): Promise<UpdateInfo | null> {
  if (typeof fetch !== 'function') return null;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    const response = await fetch(RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!response.ok) return null;
    const release = (await response.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      draft?: boolean;
      prerelease?: boolean;
      html_url?: string;
      published_at?: string;
      assets?: { name?: string; browser_download_url?: string; size?: number }[];
    };
    if (!release || release.draft || release.prerelease) return null;

    const tag = String(release.tag_name || '');
    const version = tag.replace(/^v/i, '');
    if (!version || !isNewerVersion(version, appVersion())) return null;

    const assets = release.assets || [];
    const apk = assets.find(
      (asset) => asset.browser_download_url && (asset.name || '').toLowerCase().endsWith('.apk'),
    );

    return {
      version,
      tag: tag || `v${version}`,
      notes: cleanNotes(release.body || ''),
      apkUrl: apk?.browser_download_url || null,
      pageUrl: release.html_url || 'https://github.com/BindasTime/Flickora/releases',
      publishedAt: release.published_at || '',
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
