// ============================================================
// Turbo Racing — persistent save data (localStorage)
// Coins, unlocks, best lap times and settings.
// ============================================================

const SAVE_KEY = 'turbo-racing-save-v1';

const DEFAULT_SAVE = {
  coins: 300,
  unlockedCars: ['falcon'],
  unlockedTracks: ['city'],
  selectedCar: 'falcon',
  selectedColor: 0,
  selectedTrack: 'city',
  bestLaps: {},          // trackId -> best lap time in seconds
  settings: {
    graphics: 'medium',  // low | medium | high
    musicVolume: 0.5,    // 0..1
    sfxVolume: 0.8,      // 0..1
    steering: 'buttons', // buttons | tilt
    difficulty: 'medium' // easy | medium | hard
  }
};

let save = load();

function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw);
    // Merge with defaults so new fields always exist.
    return {
      ...structuredClone(DEFAULT_SAVE),
      ...parsed,
      settings: { ...DEFAULT_SAVE.settings, ...(parsed.settings || {}) },
      bestLaps: parsed.bestLaps || {}
    };
  } catch (e) {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function persist() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch (e) {
    // Storage full or blocked — the game still runs for this session.
  }
}

export function getSave() {
  return save;
}

export function addCoins(amount) {
  save.coins = Math.max(0, save.coins + amount);
  persist();
  return save.coins;
}

export function spendCoins(amount) {
  if (save.coins < amount) return false;
  save.coins -= amount;
  persist();
  return true;
}

export function isCarUnlocked(id) {
  return save.unlockedCars.includes(id);
}
export function isTrackUnlocked(id) {
  return save.unlockedTracks.includes(id);
}

export function unlockCar(id) {
  if (!save.unlockedCars.includes(id)) save.unlockedCars.push(id);
  persist();
}
export function unlockTrack(id) {
  if (!save.unlockedTracks.includes(id)) save.unlockedTracks.push(id);
  persist();
}

export function selectCar(id, colorIndex) {
  save.selectedCar = id;
  if (typeof colorIndex === 'number') save.selectedColor = colorIndex;
  persist();
}
export function selectColor(colorIndex) {
  save.selectedColor = colorIndex;
  persist();
}
export function selectTrack(id) {
  save.selectedTrack = id;
  persist();
}

export function getBestLap(trackId) {
  const t = save.bestLaps[trackId];
  return typeof t === 'number' ? t : null;
}

// Returns true if this lap is a new best for the track.
export function recordBestLap(trackId, seconds) {
  const current = getBestLap(trackId);
  if (current === null || seconds < current) {
    save.bestLaps[trackId] = seconds;
    persist();
    return true;
  }
  return false;
}

export function updateSettings(patch) {
  save.settings = { ...save.settings, ...patch };
  persist();
  return save.settings;
}
