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
import { checkForUpdate } from './updateCheck.js';

const container = document.getElementById('game-container');
const game = new Game(container);
const input = new Input();
const ui = new UI(game, input);

// Apply saved settings.
const settings = getSave().settings;
game.setQuality(settings.graphics);
game.vibrationEnabled = settings.vibration !== false;
audio.setMusicVolume(settings.musicVolume);
audio.setSfxVolume(settings.sfxVolume);
input.setSteeringMode(settings.steering);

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
  if (document.hidden && (game.mode === 'racing' || game.mode === 'countdown')) {
    ui.openPause();
  }
});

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

// In-app update check (GitHub Releases). Never blocks the game;
// the popup queues behind the splash if needed.
checkForUpdate().then((info) => {
  if (info) setTimeout(() => ui.showUpdate(info), 2600);
});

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
