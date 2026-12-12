// ============================================================
// Turbo Racing — in-app update check.
// On launch, asks the GitHub Releases API for the latest
// release of this repo. If its tag is newer than the installed
// version, the UI shows a popup with the release notes and a
// download button for the APK asset.
// If the API is unreachable (rate limit, network), it falls
// back to the public releases Atom feed so the check still
// works. Note: the repository must be public; on a private
// repo this silently no-ops.
// ============================================================

import { GAME_VERSION, GITHUB_REPO } from './config.js';

function parseVersion(v) {
  return String(v).replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
}

export function isNewerVersion(latest, current) {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

async function fetchWithTimeout(url, options = {}, ms = 8000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: controller.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timeout);
  }
}

async function checkViaApi() {
  const res = await fetchWithTimeout(
    `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
    { headers: { Accept: 'application/vnd.github+json' } }
  );
  if (!res.ok) throw new Error(`GitHub API ${res.status}`);
  const data = await res.json();
  const latestTag = data.tag_name || '';
  if (!isNewerVersion(latestTag, GAME_VERSION)) return null;
  const apkAsset = (data.assets || []).find(
    a => a.name && a.name.toLowerCase().endsWith('.apk'));
  return {
    version: latestTag.replace(/^v/i, ''),
    notes: (data.body || '').trim(),
    downloadUrl: apkAsset ? apkAsset.browser_download_url : data.html_url,
    releaseUrl: data.html_url
  };
}

async function checkViaAtomFeed() {
  const res = await fetchWithTimeout(
    `https://github.com/${GITHUB_REPO}/releases.atom`);
  if (!res.ok) throw new Error(`Releases feed ${res.status}`);
  const text = await res.text();
  // First entry link looks like .../releases/tag/v2.0.1
  const match = text.match(/\/releases\/tag\/v?([\d.]+)/);
  if (!match) throw new Error('No releases found');
  const latest = match[1];
  if (!isNewerVersion(latest, GAME_VERSION)) return null;
  return {
    version: latest,
    notes: '',
    downloadUrl: `https://github.com/${GITHUB_REPO}/releases/download/v${latest}/TurboRacing-v${latest}.apk`,
    releaseUrl: `https://github.com/${GITHUB_REPO}/releases/tag/v${latest}`
  };
}

// Returns { status: 'update' | 'latest' | 'error', info, error }.
export async function checkForUpdateDetailed() {
  try {
    const info = await checkViaApi();
    return { status: info ? 'update' : 'latest', info };
  } catch (apiError) {
    try {
      const info = await checkViaAtomFeed();
      return { status: info ? 'update' : 'latest', info };
    } catch (feedError) {
      return { status: 'error', info: null, error: feedError.message || apiError.message };
    }
  }
}

// Resolves to { version, notes, downloadUrl, releaseUrl } or null.
export async function checkForUpdate() {
  const result = await checkForUpdateDetailed();
  return result.info;
}
