// ============================================================
// Turbo Racing v2 — persistent save data (localStorage)
// Coins, gems, XP, levels, stars, cars, upgrades,
// customization, achievements, best times and settings.
// Migrates the v1 save automatically.
// ============================================================

import { xpForNextLevel, levelUpReward, UPGRADE_STATS, UPGRADE_MAX } from './config.js';

const SAVE_KEY = 'turbo-racing-save-v2';
const OLD_SAVE_KEY = 'turbo-racing-save-v1';

function defaultSave() {
  return {
    version: 2,
    coins: 300,
    gems: 0,
    xp: 0,
    playerLevel: 1,
    unlockedLevel: 1,          // highest level available to play
    stars: {},                 // levelId -> 0..3 (best)
    bestTimes: {},             // levelId -> best total race time (s)
    bestLaps: {},              // levelId -> best lap time (s)
    ownedCars: ['spark'],
    selectedCar: 'spark',
    upgrades: {},              // carId -> { statId: 0..10 }
    customization: {},         // carId -> { paint, rim, neon, spoiler } (ids)
    ownedCustom: { paints: ['stock'], rims: ['stock'], neons: ['none'], spoilers: ['stock', 'none'] },
    achievementsClaimed: [],
    stats: {
      coinsCollected: 0, gemsCollected: 0, racesFinished: 0, racesWon: 0,
      bossWins: 0, upgradesBought: 0, bestComboTier: 0, distanceKm: 0,
      spinsDone: 0, drifts: 0, nitroUses: 0
    },
    lastSpinDate: '',
    profile: { name: 'Player', avatar: '🏁' },
    settings: {
      graphics: 'medium',      // low | medium | high
      musicVolume: 0.5,
      sfxVolume: 0.8,
      steering: 'buttons',     // buttons | tilt
      camera: 'chase',         // chase | hood
      vibration: true,
      difficulty: 'medium',    // easy | medium | hard (scales AI)
      language: 'en'           // en | bn
    }
  };
}

let save = load();

function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return mergeDefaults(JSON.parse(raw));
    // Migrate from v1 if present.
    const oldRaw = localStorage.getItem(OLD_SAVE_KEY);
    if (oldRaw) {
      const old = JSON.parse(oldRaw);
      const s = defaultSave();
      s.coins = Math.max(s.coins, old.coins || 0);
      const carMap = { falcon: 'falcon', viper: 'viper', titan: 'titan' };
      (old.unlockedCars || []).forEach(id => {
        if (carMap[id] && !s.ownedCars.includes(carMap[id])) s.ownedCars.push(carMap[id]);
      });
      if (old.selectedCar && s.ownedCars.includes(old.selectedCar)) s.selectedCar = old.selectedCar;
      if (old.settings) s.settings = { ...s.settings, ...old.settings };
      return s;
    }
  } catch (e) { /* fall through to defaults */ }
  return defaultSave();
}

function mergeDefaults(parsed) {
  const d = defaultSave();
  const merged = { ...d, ...parsed };
  merged.settings = { ...d.settings, ...(parsed.settings || {}) };
  merged.stats = { ...d.stats, ...(parsed.stats || {}) };
  merged.ownedCustom = { ...d.ownedCustom, ...(parsed.ownedCustom || {}) };
  merged.stars = parsed.stars || {};
  merged.bestTimes = parsed.bestTimes || {};
  merged.bestLaps = parsed.bestLaps || {};
  merged.upgrades = parsed.upgrades || {};
  merged.customization = parsed.customization || {};
  merged.achievementsClaimed = parsed.achievementsClaimed || [];
  merged.profile = { ...d.profile, ...(parsed.profile || {}) };
  // Retroactive unlock: finishing a level unlocks the next one,
  // even if it was finished before this rule existed.
  const finishedLevels = Object.keys(merged.bestTimes).map(Number).filter(n => n >= 1 && n < 30);
  if (finishedLevels.length) {
    merged.unlockedLevel = Math.max(merged.unlockedLevel || 1, Math.max(...finishedLevels) + 1);
  }
  if (!merged.ownedCars || !merged.ownedCars.length) merged.ownedCars = ['spark'];
  return merged;
}

export function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* storage blocked */ }
}
export function getSave() { return save; }

export function resetProgress() {
  save = defaultSave();
  persist();
  return save;
}

// ---- currency ------------------------------------------------
export function addCoins(amount) {
  save.coins = Math.max(0, Math.round(save.coins + amount));
  persist();
  return save.coins;
}
export function spendCoins(amount) {
  if (save.coins < amount) return false;
  save.coins -= amount;
  persist();
  return true;
}
export function addGems(amount) {
  save.gems = Math.max(0, Math.round(save.gems + amount));
  persist();
  return save.gems;
}

// ---- XP / player level ---------------------------------------
// Returns array of level-up events [{level, coins, gems}].
export function addXP(amount) {
  const events = [];
  if (save.playerLevel >= 50) { save.xp = 0; persist(); return events; }
  save.xp += amount;
  while (save.playerLevel < 50 && save.xp >= xpForNextLevel(save.playerLevel)) {
    save.xp -= xpForNextLevel(save.playerLevel);
    save.playerLevel += 1;
    const reward = levelUpReward(save.playerLevel);
    save.coins += reward.coins;
    save.gems += reward.gems;
    events.push({ level: save.playerLevel, coins: reward.coins, gems: reward.gems });
  }
  if (save.playerLevel >= 50) save.xp = 0;
  persist();
  return events;
}

// ---- levels / stars ------------------------------------------
export function getStars(levelId) { return save.stars[levelId] || 0; }
export function totalStars() {
  return Object.values(save.stars).reduce((a, b) => a + b, 0);
}
// Records a level result; returns { newStars, unlockedNext }.
// Finishing the race unlocks the next level (stars are goals,
// not a gate), and it is saved immediately — no need to tap NEXT.
export function recordLevelResult(levelId, stars, totalTime, finished = true) {
  const prev = getStars(levelId);
  const best = Math.max(prev, stars);
  save.stars[levelId] = best;
  if (typeof totalTime === 'number') {
    const bt = save.bestTimes[levelId];
    if (bt === undefined || totalTime < bt) save.bestTimes[levelId] = totalTime;
  }
  let unlockedNext = false;
  if (finished && levelId >= save.unlockedLevel && levelId < 30) {
    save.unlockedLevel = levelId + 1;
    unlockedNext = true;
  }
  persist();
  return { newStars: best - prev, totalStarsForLevel: best, unlockedNext };
}
export function isLevelUnlocked(levelId) { return levelId <= save.unlockedLevel; }

export function getBestLap(levelId) {
  const t = save.bestLaps[levelId];
  return typeof t === 'number' ? t : null;
}
export function recordBestLap(levelId, seconds) {
  const cur = getBestLap(levelId);
  if (cur === null || seconds < cur) {
    save.bestLaps[levelId] = seconds;
    persist();
    return true;
  }
  return false;
}

// ---- cars / upgrades / customization -------------------------
export function ownsCar(id) { return save.ownedCars.includes(id); }
export function unlockCar(id) {
  if (!save.ownedCars.includes(id)) save.ownedCars.push(id);
  persist();
}
export function selectCar(id) { save.selectedCar = id; persist(); }

export function getUpgrades(carId) {
  if (!save.upgrades[carId]) {
    save.upgrades[carId] = {};
    UPGRADE_STATS.forEach(s => { save.upgrades[carId][s.id] = 0; });
  }
  return save.upgrades[carId];
}
export function buyUpgrade(carId, statId) {
  const up = getUpgrades(carId);
  if (up[statId] >= UPGRADE_MAX) return false;
  up[statId] += 1;
  save.stats.upgradesBought += 1;
  persist();
  return true;
}
export function isCarMaxed(carId) {
  const up = getUpgrades(carId);
  return UPGRADE_STATS.every(s => up[s.id] >= UPGRADE_MAX);
}
export function maxedCarCount() {
  return save.ownedCars.filter(id => isCarMaxed(id)).length;
}

export function getCustomization(carId) {
  if (!save.customization[carId]) {
    save.customization[carId] = { paint: 'stock', rim: 'stock', neon: 'none', spoiler: 'stock' };
  }
  return save.customization[carId];
}
export function setCustomization(carId, kind, optionId) {
  // kind: 'paint' | 'rim' | 'neon' | 'spoiler'
  getCustomization(carId)[kind] = optionId;
  persist();
}
export function ownsCustom(kindPlural, optionId) {
  return (save.ownedCustom[kindPlural] || []).includes(optionId);
}
export function unlockCustom(kindPlural, optionId) {
  if (!save.ownedCustom[kindPlural].includes(optionId)) save.ownedCustom[kindPlural].push(optionId);
  persist();
}

// ---- stats / achievements ------------------------------------
export function bumpStat(key, amount = 1) {
  save.stats[key] = (save.stats[key] || 0) + amount;
  persist();
  return save.stats[key];
}
export function setStatMax(key, value) {
  if (value > (save.stats[key] || 0)) { save.stats[key] = value; persist(); }
}
export function metricValue(metric) {
  if (metric === 'starsTotal') return totalStars();
  if (metric === 'carsOwned') return save.ownedCars.length;
  if (metric === 'maxedCars') return maxedCarCount();
  return save.stats[metric] || 0;
}
export function claimAchievement(id) {
  if (!save.achievementsClaimed.includes(id)) save.achievementsClaimed.push(id);
  persist();
}

// ---- daily spin ----------------------------------------------
export function canSpinToday() {
  return save.lastSpinDate !== new Date().toDateString();
}
export function markSpinDone() {
  save.lastSpinDate = new Date().toDateString();
  save.stats.spinsDone += 1;
  persist();
}

// ---- settings --------------------------------------------------
export function updateSettings(patch) {
  save.settings = { ...save.settings, ...patch };
  persist();
  return save.settings;
}

// ---- player profile ------------------------------------------
export function getProfile() { return save.profile; }
export function setProfileName(name) {
  const clean = String(name || '').trim().slice(0, 16);
  if (clean) save.profile.name = clean;
  persist();
  return save.profile;
}
export function setProfileAvatar(avatar) {
  if (avatar) save.profile.avatar = avatar;
  persist();
  return save.profile;
}
