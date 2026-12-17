// ============================================================
// Turbo Racing v2 — entry point.
// Wires the game, input and UI together, applies saved
// settings, runs the render loop and checks for updates.
// ============================================================

import { Game } from './game.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { audio } from './audio.js';
import { getSave } from './save.js';
import { checkForUpdateDetailed } from './updateCheck.js';
import { setLanguage } from './i18n.js';
import { initAds } from './ads.js';

const container = document.getElementById('game-container');
const game = new Game(container);
const input = new Input();
const ui = new UI(game, input);

// Apply saved settings.
const settings = getSave().settings;
setLanguage(settings.language || 'en');
game.setQuality(settings.graphics);
game.vibrationEnabled = settings.vibration !== false;
audio.setMusicVolume(settings.musicVolume);
audio.setSfxVolume(settings.sfxVolume);
input.setSteeringMode(settings.steering);

// Unity Ads init in startup main path (never inside reset/settings).
initAds();

// Splash screen, then the main menu with the garage showcase.
ui.splash();

// First user interaction unlocks audio (browser policy) and
// starts the menu music.
function unlockAudio() {
  audio.init();
  if (game.mode === 'menu') audio.startMusic();
  window.removeEventListener('pointerdown', unlockAudio);
  window.removeEventListener('keydown', unlockAudio);
}
window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);

// Lock to landscape where the platform allows it. The Android
// manifest also requests landscape, so this is a bonus for web.
async function lockLandscape() {
  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch (e) {
    // Not supported / not fullscreen — the rotate hint covers it.
  }
}
lockLandscape();

// Rotate hint on portrait phones.
function updateRotateHint() {
  const portrait = window.innerHeight > window.innerWidth;
  document.getElementById('rotate-hint').classList.toggle('hidden', !portrait);
}
window.addEventListener('resize', updateRotateHint);
window.addEventListener('orientationchange', updateRotateHint);
updateRotateHint();

// Auto-pause when the app/tab goes to the background.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    audio.silence('hidden');
    if (game.mode === 'racing' || game.mode === 'countdown') ui.openPause();
  } else {
    audio.unsilence('hidden');
  }
});
window.addEventListener('pagehide', () => audio.silence('hidden'));
window.addEventListener('blur', () => audio.silence('hidden'));
window.addEventListener('focus', () => { if (!document.hidden) audio.unsilence('hidden'); });

// Keep the screen awake during races where supported.
let wakeLock = null;
async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
  } catch (e) { /* not critical */ }
}
requestWakeLock();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) requestWakeLock();
});

// In-app update check (GitHub Releases). Runs on launch and
// every time the main menu is shown (throttled), plus manually
// from Settings. The popup never interrupts a race — it waits
// until the player is back in the menus.
let pendingUpdate = null;
let shownUpdateVersion = null;
let lastUpdateCheck = 0;

async function runUpdateCheck(manual = false) {
  const now = Date.now();
  if (!manual && now - lastUpdateCheck < 60_000) {
    if (pendingUpdate) maybeShowUpdate();
    return;
  }
  lastUpdateCheck = now;
  if (manual) ui.toast('🔍 Checking for updates…');
  const result = await checkForUpdateDetailed();
  if (result.status === 'update') {
    pendingUpdate = result.info;
    maybeShowUpdate(manual);
  } else if (manual && result.status === 'latest') {
    ui.toast('✅ You already have the latest version');
  } else if (manual && result.status === 'error') {
    ui.toast('⚠️ Could not check — check internet and try again');
  }
}

function maybeShowUpdate(force = false) {
  if (!pendingUpdate) return;
  if (!force && shownUpdateVersion === pendingUpdate.version) return;
  if (game.mode === 'racing' || game.mode === 'countdown' || game.mode === 'paused') return;
  shownUpdateVersion = pendingUpdate.version;
  ui.showUpdate(pendingUpdate);
}

ui.onMenuShown = () => runUpdateCheck(false);
ui.onCheckUpdate = (manual) => runUpdateCheck(manual);
setTimeout(() => runUpdateCheck(false), 2500);

// Main loop with a clamped delta for stable physics.
let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  game.update(dt);
  ui.updateHud();
}
requestAnimationFrame(loop);
