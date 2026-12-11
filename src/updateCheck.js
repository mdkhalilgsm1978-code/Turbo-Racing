// ============================================================
// Turbo Racing — in-app update check.
// On launch, asks the GitHub Releases API for the latest
// release of this repo. If its tag is newer than the installed
// version, the UI shows a popup with the release notes and a
// download button for the APK asset.
// Note: the repository must be public for the unauthenticated
// API call to succeed; on a private repo this silently no-ops.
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

// Resolves to { version, notes, downloadUrl, releaseUrl } or null.
export async function checkForUpdate() {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
      {
        headers: { Accept: 'application/vnd.github+json' },
        signal: controller.signal
      }
    );
    clearTimeout(timeout);
    if (!res.ok) return null;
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
  } catch (e) {
    // Offline or API unreachable — never block the game.
    return null;
  }
}
