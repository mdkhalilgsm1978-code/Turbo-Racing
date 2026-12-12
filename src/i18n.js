// ============================================================
// Golden Village — English / বাংলা UI strings.
// Static HTML uses data-i18n attributes; dynamic UI text uses
// t('key'). Language is stored in save settings.
// ============================================================

const STRINGS = {
  en: {
    play: '▶  PLAY', levels: '🗺️  LEVELS', garage: '🚗  GARAGE',
    shop: '🛒  SHOP', settings: '⚙️  SETTINGS',
    levelsTitle: 'LEVELS', garageTitle: 'GARAGE', shopTitle: 'SHOP',
    settingsTitle: 'SETTINGS',
    upgrade: 'UPGRADE', paint: 'PAINT', parts: 'ACCESSORIES',
    dragRotate: '⟲ drag to rotate',
    dailySpin: '🎡 DAILY FREE SPIN', spinFree: 'SPIN FREE',
    spinNote: 'One free spin every day!', achievements: '🏆 ACHIEVEMENTS',
    race: '🏁 RACE', timeTrial: '⏱ TIME TRIAL',
    aiDifficulty: 'AI Difficulty', easy: 'Easy', medium: 'Medium', hard: 'Hard',
    yourCar: 'Your car', bestLap: 'Best lap', start: 'START ▶',
    graphics: 'Graphics', difficulty: 'Difficulty', steering: 'Steering',
    camera: 'Camera', vibration: 'Vibration', language: 'Language',
    low: 'Low', high: 'High', buttons: 'Buttons', tilt: 'Tilt',
    chase: 'Chase', hood: 'Hood', on: 'On', off: 'Off',
    musicVolume: 'Music volume', effectsVolume: 'Effects volume',
    checkUpdate: '⬇ CHECK FOR UPDATE', resetProgress: '🗑 RESET PROGRESS',
    paused: '⏸ PAUSED', resume: '▶ RESUME', restart: '↻ RESTART',
    finish: '🏁 FINISH', mainMenu: '⌂ MAIN MENU',
    totalTime: 'Total time', positionBonus: 'Position bonus',
    coinsCollected: 'Coins collected', totalEarned: 'Total earned',
    next: 'NEXT ▶', retry: '↻ RETRY', menu: '⌂ MENU',
    wrongWay: '⚠ WRONG WAY!', brake: 'BRAKE', gas: 'GAS',
    rotateHint: '📱 Rotate your phone to landscape for the best view',
    loading: 'Loading the village…',
    level: 'LEVEL', lap: 'LAP',
    select: 'SELECT', selected: '✓ SELECTED', locked: '🔒 LOCKED',
    victory: 'VICTORY!', greatRace: 'GREAT RACE!', finished: 'FINISHED!',
    profile: '👤 PLAYER PROFILE', yourName: 'Your name',
    chooseAvatar: 'Choose avatar', saveProfile: '💾 SAVE PROFILE',
    cancel: 'CANCEL', playerLevel: 'Player Level', stars: 'Stars',
    racesFinished: 'Races finished', racesWon: 'Races won',
    distanceDriven: 'Distance driven',
    goals: 'Goals', beatBoss: 'Beat the boss',
    finishTop: 'Finish top', collectCoins: 'Collect', ofCoins: 'of coins',
    finishUnder: 'Finish under',
    sunrise: '🌅 Sunrise', noon: '☀️ Noon', goldenHour: '🌇 Golden Hour',
    nightLanterns: '🌙 Night · Lanterns', rain: '🌧️ Rain',
    dustWind: '💨 Dust Wind', snow: '❄️ Snow', laps: 'laps', reverse: 'Reverse'
  },
  bn: {
    play: '▶  খেলো', levels: '🗺️  লেভেল', garage: '🚗  গ্যারেজ',
    shop: '🛒  দোকান', settings: '⚙️  সেটিংস',
    levelsTitle: 'লেভেল', garageTitle: 'গ্যারেজ', shopTitle: 'দোকান',
    settingsTitle: 'সেটিংস',
    upgrade: 'আপগ্রেড', paint: 'রঙ', parts: 'সাজসজ্জা',
    dragRotate: '⟲ ঘোরাতে টানো',
    dailySpin: '🎡 প্রতিদিনের ফ্রি স্পিন', spinFree: 'ফ্রি স্পিন',
    spinNote: 'প্রতিদিন একটি ফ্রি স্পিন!', achievements: '🏆 অর্জন',
    race: '🏁 রেস', timeTrial: '⏱ টাইম ট্রায়াল',
    aiDifficulty: 'প্রতিপক্ষের মাত্রা', easy: 'সহজ', medium: 'মাঝারি', hard: 'কঠিন',
    yourCar: 'তোমার গাড়ি', bestLap: 'সেরা ল্যাপ', start: 'শুরু ▶',
    graphics: 'গ্রাফিক্স', difficulty: 'কঠিনতা', steering: 'স্টিয়ারিং',
    camera: 'ক্যামেরা', vibration: 'ভাইব্রেশন', language: 'ভাষা',
    low: 'কম', high: 'বেশি', buttons: 'বাটন', tilt: 'কাত করা',
    chase: 'পেছনে', hood: 'বনেট', on: 'চালু', off: 'বন্ধ',
    musicVolume: 'গানের শব্দ', effectsVolume: 'ইফেক্টের শব্দ',
    checkUpdate: '⬇ আপডেট চেক করো', resetProgress: '🗑 সব মুছে ফেলো',
    paused: '⏸ থামানো হয়েছে', resume: '▶ চালিয়ে যাও', restart: '↻ আবার শুরু',
    finish: '🏁 শেষ করো', mainMenu: '⌂ প্রধান মেনু',
    totalTime: 'মোট সময়', positionBonus: 'অবস্থানের বোনাস',
    coinsCollected: 'সংগ্রহ করা কয়েন', totalEarned: 'মোট আয়',
    next: 'পরের ▶', retry: '↻ আবার', menu: '⌂ মেনু',
    wrongWay: '⚠ ভুল পথ!', brake: 'ব্রেক', gas: 'গ্যাস',
    rotateHint: '📱 ভালো দেখতে ফোনটা আড়াআড়ি ঘোরাও',
    loading: 'গ্রাম লোড হচ্ছে…',
    level: 'লেভেল', lap: 'ল্যাপ',
    select: 'বেছে নাও', selected: '✓ বেছে নেওয়া', locked: '🔒 বন্ধ',
    victory: 'জয়!', greatRace: 'দারুণ রেস!', finished: 'শেষ!',
    profile: '👤 খেলোয়াড়ের প্রোফাইল', yourName: 'তোমার নাম',
    chooseAvatar: 'ছবি বেছে নাও', saveProfile: '💾 সেভ করো',
    cancel: 'বাতিল', playerLevel: 'খেলোয়াড়ের লেভেল', stars: 'স্টার',
    racesFinished: 'শেষ করা রেস', racesWon: 'জেতা রেস',
    distanceDriven: 'চালানো দূরত্ব',
    goals: 'লক্ষ্য', beatBoss: 'বসকে হারাও',
    finishTop: 'সেরা', collectCoins: 'সংগ্রহ করো', ofCoins: 'কয়েন',
    finishUnder: 'সময়ের মধ্যে শেষ করো',
    sunrise: '🌅 সকাল', noon: '☀️ দুপুর', goldenHour: '🌇 সোনালি বিকেল',
    nightLanterns: '🌙 রাত · লণ্ঠন', rain: '🌧️ বৃষ্টি',
    dustWind: '💨 ধুলো-হাওয়া', snow: '❄️ তুষার', laps: 'ল্যাপ', reverse: 'উল্টো পথ'
  }
};

let currentLanguage = 'en';

export function setLanguage(lang) {
  currentLanguage = STRINGS[lang] ? lang : 'en';
  document.documentElement.lang = currentLanguage === 'bn' ? 'bn' : 'en';
  document.body.classList.toggle('lang-bn', currentLanguage === 'bn');
  applyI18n();
  return currentLanguage;
}

export function getLanguage() { return currentLanguage; }

export function t(key) {
  return (STRINGS[currentLanguage] && STRINGS[currentLanguage][key]) ||
    STRINGS.en[key] || key;
}

export function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });
}
