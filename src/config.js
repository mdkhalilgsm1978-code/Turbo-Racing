// ============================================================
// Turbo Racing v2 — game configuration
// Cars, upgrades, customization, worlds, 30 levels, XP,
// achievements and tuning constants live here.
// ============================================================

export const GAME_VERSION = '2.0.1';
export const GITHUB_REPO = 'mdkhalilgsm1978-code/Turbo-Racing';

// ------------------------------------------------------------
// Cars (6). Physics values drive the feel; upgrade levels add
// on top (see applyUpgrades). price 0 = owned from the start.
// ------------------------------------------------------------
export const CARS = [
  {
    id: 'spark', name: 'Spark Hatch', tier: 1, price: 0, bodyStyle: 'hatch',
    description: 'Friendly starter hatchback. Slow but super stable.',
    physics: { topSpeed: 40, enginePower: 8200, brakePower: 13500, reverseSpeed: 11, grip: 10.2, steerRate: 2.3, mass: 900, nitroPower: 6200 },
    colors: [0x00c2ff, 0xffcf3f, 0xff4d6d]
  },
  {
    id: 'falcon', name: 'Falcon GT', tier: 2, price: 800, bodyStyle: 'sport',
    description: 'Balanced sports coupe. Easy to drive, forgiving in corners.',
    physics: { topSpeed: 46, enginePower: 10000, brakePower: 15000, reverseSpeed: 12, grip: 9.5, steerRate: 2.35, mass: 950, nitroPower: 7500 },
    colors: [0xd7263d, 0x1b6fd1, 0xf5b301]
  },
  {
    id: 'viper', name: 'Viper R', tier: 3, price: 2000, bodyStyle: 'muscle',
    description: 'Muscle power. Fast and sharp, but the rear loves to slide.',
    physics: { topSpeed: 54, enginePower: 12200, brakePower: 16500, reverseSpeed: 13, grip: 7.6, steerRate: 2.55, mass: 1020, nitroPower: 9200 },
    colors: [0x2ecc40, 0x23232e, 0xe85d04]
  },
  {
    id: 'phantom', name: 'Phantom S', tier: 4, price: 4500, bodyStyle: 'coupe',
    description: 'Sleek grand tourer with huge grip and calm high-speed manners.',
    physics: { topSpeed: 58, enginePower: 13300, brakePower: 18200, reverseSpeed: 13, grip: 10.4, steerRate: 2.6, mass: 980, nitroPower: 10400 },
    colors: [0x8e9aaf, 0x0f4c5c, 0x9a031e]
  },
  {
    id: 'titan', name: 'Titan X', tier: 5, price: 8000, bodyStyle: 'hyper',
    description: 'Top-tier hypercar. Brutal acceleration, huge top speed.',
    physics: { topSpeed: 63, enginePower: 14200, brakePower: 19000, reverseSpeed: 14, grip: 8.6, steerRate: 2.7, mass: 900, nitroPower: 11500 },
    colors: [0xf4f6f8, 0x5a189a, 0x151515]
  },
  {
    id: 'aurora', name: 'Aurora One', tier: 6, price: 15000, bodyStyle: 'hyper2',
    description: 'The ultimate machine. Electric fury, 250+ km/h, razor handling.',
    physics: { topSpeed: 70, enginePower: 16200, brakePower: 21500, reverseSpeed: 15, grip: 9.8, steerRate: 2.85, mass: 860, nitroPower: 13800 },
    colors: [0x00f5d4, 0xf15bb5, 0xfee440]
  }
];

export function getCar(id) { return CARS.find(c => c.id === id) || CARS[0]; }

// ------------------------------------------------------------
// Upgrades: 5 stats x 10 levels per car.
// ------------------------------------------------------------
export const UPGRADE_STATS = [
  { id: 'topSpeed',     label: 'Top Speed',    icon: '⚡' },
  { id: 'acceleration', label: 'Acceleration', icon: '🚀' },
  { id: 'handling',     label: 'Handling',     icon: '🎯' },
  { id: 'nitro',        label: 'Nitro',        icon: '🔥' },
  { id: 'brakes',       label: 'Brakes',       icon: '🛑' }
];
export const UPGRADE_MAX = 10;

// Cost to go from `level` to level+1 for a car of this tier.
export function upgradeCost(car, level) {
  const base = 90 * Math.pow(level + 1, 1.55) * (0.7 + car.tier * 0.35);
  return Math.round(base / 10) * 10;
}

// Returns physics with upgrade levels applied. `up` is
// { topSpeed:0..10, acceleration:.., handling:.., nitro:.., brakes:.. }
export function applyUpgrades(car, up = {}) {
  const p = { ...car.physics };
  const l = s => Math.min(UPGRADE_MAX, Math.max(0, up[s] || 0));
  p.topSpeed += l('topSpeed') * 1.25;                    // +12.5 m/s max (~45 km/h)
  p.enginePower *= 1 + l('acceleration') * 0.045;
  p.grip *= 1 + l('handling') * 0.032;
  p.steerRate *= 1 + l('handling') * 0.014;
  p.nitroPower *= 1 + l('nitro') * 0.055;
  p.nitroCapacity = NITRO.capacity + l('nitro') * 7;     // bigger tank too
  p.brakePower *= 1 + l('brakes') * 0.055;
  return p;
}

// 0..1 bar values for the garage UI.
export function statBars(physics) {
  const norm = (v, lo, hi) => Math.max(0.04, Math.min(1, (v - lo) / (hi - lo)));
  return {
    topSpeed: norm(physics.topSpeed, 36, 84),
    acceleration: norm(physics.enginePower, 7000, 24000),
    handling: norm(physics.grip, 6, 14.5),
    nitro: norm(physics.nitroPower, 5000, 21000),
    brakes: norm(physics.brakePower, 10000, 34000)
  };
}

// Human-readable numbers shown next to bars (before → after).
export function statNumbers(physics) {
  return {
    topSpeed: `${Math.round(physics.topSpeed * 3.6)} km/h`,
    acceleration: `${(physics.enginePower / 1000).toFixed(1)} kN`,
    handling: physics.grip.toFixed(1),
    nitro: `${(physics.nitroPower / 1000).toFixed(1)} kN`,
    brakes: `${(physics.brakePower / 1000).toFixed(1)} kN`
  };
}

// ------------------------------------------------------------
// Customization catalog. Unlocks are global (buy once, use on
// any car); the chosen option is stored per car.
// ------------------------------------------------------------
export const PAINTS = [
  { id: 'stock',    name: 'Stock',        price: 0,    color: null },
  { id: 'cyan',     name: 'Neon Cyan',    price: 200,  color: 0x00e5ff, emissive: 0x003a44 },
  { id: 'magenta',  name: 'Magenta Pop',  price: 200,  color: 0xff2e97, emissive: 0x3d0a24 },
  { id: 'orange',   name: 'Solar Orange', price: 200,  color: 0xff7b00 },
  { id: 'lime',     name: 'Acid Lime',    price: 300,  color: 0xa6ff00, emissive: 0x223300 },
  { id: 'purple',   name: 'Royal Purple', price: 300,  color: 0x7b2ff7 },
  { id: 'gold',     name: '24K Gold',     price: 800,  color: 0xd4af37, metalness: 0.95, roughness: 0.25 },
  { id: 'chrome',   name: 'Liquid Chrome',price: 1000, color: 0xe8ecef, metalness: 1.0, roughness: 0.08 },
  { id: 'carbon',   name: 'Stealth Carbon',price: 600, color: 0x111418, metalness: 0.6, roughness: 0.4 },
  { id: 'pink',     name: 'Bubblegum',    price: 250,  color: 0xff8fab },
  { id: 'teal',     name: 'Deep Teal',    price: 250,  color: 0x008080 },
  { id: 'white',    name: 'Pearl White',  price: 350,  color: 0xf8f9fa, metalness: 0.4, roughness: 0.3 }
];
export const RIMS = [
  { id: 'stock',  name: 'Stock Rims',  price: 0,    color: 0x2b2f36, spokes: 5 },
  { id: 'sport',  name: 'Sport Spokes',price: 300,  color: 0xc0c6ce, spokes: 5 },
  { id: 'chrome', name: 'Chrome Dish', price: 600,  color: 0xf2f4f6, spokes: 3, metalness: 1 },
  { id: 'neon',   name: 'Neon Rings',  price: 1000, color: 0x00e5ff, spokes: 5, emissive: 0x00e5ff }
];
export const NEONS = [
  { id: 'none',    name: 'No Underglow', price: 0,   color: null },
  { id: 'cyan',    name: 'Cyan Glow',    price: 500, color: 0x00e5ff },
  { id: 'magenta', name: 'Magenta Glow', price: 500, color: 0xff2e97 },
  { id: 'orange',  name: 'Orange Glow',  price: 500, color: 0xff7b00 },
  { id: 'green',   name: 'Toxic Green',  price: 500, color: 0x39ff14 },
  { id: 'purple',  name: 'UV Purple',    price: 600, color: 0x9d4edd }
];
export const SPOILERS = [
  { id: 'stock',  name: 'Stock Spoiler', price: 0,    style: 'stock' },
  { id: 'none',   name: 'Clean Rear',    price: 150,  style: 'none' },
  { id: 'gt',     name: 'GT Wing',       price: 400,  style: 'gt' },
  { id: 'carbon', name: 'Carbon Wing',   price: 800,  style: 'carbon' },
  { id: 'double', name: 'Double Wing',   price: 1200, style: 'double' }
];
export const CUSTOM_CATALOGS = { paints: PAINTS, rims: RIMS, neons: NEONS, spoilers: SPOILERS };

// ------------------------------------------------------------
// Worlds and track layouts. `points` are [x,z] control points
// of a closed loop smoothed by a Catmull-Rom spline.
// ------------------------------------------------------------
export const WORLDS = [
  {
    id: 'city', name: 'Neon City', theme: 'city', weather: 'rain',
    sky: 0x87b5e0, fog: 0xa8c6e4, fogNear: 180, fogFar: 720,
    ground: 0x3d4451, road: 0x2b2f36, sunColor: 0xfff2d9, sunIntensity: 2.6, ambientIntensity: 0.75,
    layouts: [
      { name: 'City Circuit', pace: 1.0, width: 16, points: [[0,-150],[70,-148],[120,-120],[128,-60],[96,-18],[110,38],[150,78],[138,132],[80,152],[24,128],[-8,158],[-66,150],[-118,112],[-104,52],[-140,6],[-128,-58],[-78,-92],[-58,-138]] },
      { name: 'Harbor Loop', pace: 1.28, width: 17, points: [[0,-170],[90,-160],[160,-100],[150,-20],[190,60],[140,140],[50,170],[-40,150],[-120,170],[-180,100],[-150,10],[-190,-70],[-120,-150],[-50,-140]] },
      { name: 'Downtown Grid', pace: 0.85, width: 15, points: [[0,-130],[60,-128],[104,-96],[84,-44],[118,-6],[92,44],[128,92],[84,138],[20,118],[-24,146],[-88,128],[-112,70],[-78,24],[-116,-28],[-96,-88],[-44,-112]] },
      { name: 'Skyline Sprint', pace: 0.9, width: 16, points: [[0,-180],[80,-150],[140,-160],[176,-90],[130,-30],[168,40],[120,110],[150,170],[60,196],[-30,164],[-110,190],[-176,120],[-140,40],[-184,-40],[-130,-120],[-60,-140]] }
    ]
  },
  {
    id: 'desert', name: 'Desert Dunes', theme: 'desert', weather: 'sandstorm',
    sky: 0xf6c177, fog: 0xf2c99a, fogNear: 200, fogFar: 820,
    ground: 0xd9a45b, road: 0x4a4238, sunColor: 0xffe3b3, sunIntensity: 2.9, ambientIntensity: 0.8,
    layouts: [
      { name: 'Desert Dash', pace: 1.3, width: 18, points: [[0,-190],[95,-178],[168,-120],[182,-38],[128,22],[158,96],[112,168],[28,186],[-42,148],[-96,176],[-168,128],[-150,44],[-196,-18],[-168,-104],[-92,-150]] },
      { name: 'Canyon Run', pace: 1.02, width: 17, points: [[0,-210],[70,-180],[150,-190],[200,-110],[150,-40],[196,40],[150,130],[180,200],[80,226],[-10,190],[-100,220],[-190,160],[-160,60],[-210,-30],[-160,-130],[-70,-170]] },
      { name: 'Dune Spiral', pace: 1.1, width: 18, points: [[0,-150],[84,-132],[128,-70],[92,-8],[134,54],[96,124],[24,150],[-52,116],[-118,140],[-156,66],[-116,0],[-158,-72],[-96,-128],[-36,-112]] },
      { name: 'Oasis Oval', pace: 1.42, width: 19, points: [[0,-200],[110,-186],[190,-110],[196,0],[160,110],[80,186],[-30,200],[-140,150],[-196,50],[-180,-80],[-100,-170]] }
    ]
  },
  {
    id: 'snow', name: 'Snowy Mountain', theme: 'snow', weather: 'snow',
    sky: 0xcfe4f7, fog: 0xdcecf8, fogNear: 150, fogFar: 640,
    ground: 0xeef4fa, road: 0x39424e, sunColor: 0xffffff, sunIntensity: 2.4, ambientIntensity: 0.9,
    layouts: [
      { name: 'Snow Peak', pace: 0.95, width: 17, points: [[0,-145],[68,-138],[104,-92],[82,-42],[112,8],[92,64],[134,108],[96,154],[28,142],[-16,168],[-84,146],[-118,92],[-92,36],[-128,-16],[-110,-80],[-56,-108],[-46,-146]] },
      { name: 'Glacier Pass', pace: 1.02, width: 16, points: [[0,-190],[76,-168],[140,-180],[182,-104],[132,-40],[176,36],[128,116],[162,182],[66,208],[-24,172],[-112,198],[-182,126],[-146,36],[-190,-52],[-132,-140],[-58,-158]] },
      { name: 'Pine Forest', pace: 0.85, width: 16, points: [[0,-140],[66,-126],[108,-78],[76,-30],[112,22],[88,76],[116,120],[68,158],[8,138],[-44,164],[-104,128],[-124,62],[-88,10],[-124,-52],[-92,-108],[-38,-120]] },
      { name: 'Aurora Ridge', pace: 1.15, width: 17, points: [[0,-175],[92,-158],[162,-96],[146,-14],[188,66],[132,146],[44,178],[-48,148],[-128,176],[-188,104],[-154,12],[-194,-76],[-122,-156],[-48,-146]] }
    ]
  }
];

export function getWorld(id) { return WORLDS.find(w => w.id === id) || WORLDS[0]; }

// ------------------------------------------------------------
// 30 levels: 10 per world. Each level varies layout, reverse,
// night, weather, laps and AI strength. Every 10th is a boss
// race against one very fast rival.
// aiPace scales AI top speed/skill (see ai.js).
// starGoals: position (finish at or better), coinPct (collect
// at least this fraction of track coins), timeFactor (target
// total seconds = trackLength * laps / (avgSpeed * timeFactor)
// where avgSpeed grows with level; computed at runtime).
// ------------------------------------------------------------
function levelTable() {
  const levels = [];
  // Per-world pattern of 10: [layout, reverse, night, weather, laps]
  const pattern = [
    [0, false, false, false, 2],
    [1, false, false, false, 2],
    [0, true,  false, false, 3],
    [2, false, true,  false, 2],
    [1, true,  false, true,  3],
    [3, false, false, false, 3],
    [2, true,  true,  true,  2],
    [3, true,  false, true,  3],
    [1, false, true,  false, 3],
    [3, false, true,  false, 3]   // boss
  ];
  WORLDS.forEach((world, wi) => {
    pattern.forEach((p, i) => {
      const n = wi * 10 + i + 1;
      const boss = i === 9;
      const progress = (n - 1) / 29;               // 0..1 across the game
      levels.push({
        id: n,
        world: world.id,
        layout: p[0],
        layoutName: world.layouts[p[0]].name,
        reverse: p[1],
        night: p[2],
        weather: p[3] ? world.weather : null,
        laps: p[4],
        boss,
        aiCount: boss ? 1 : 5,
        aiPace: boss ? 1.0 + wi * 0.015 : 0.76 + progress * 0.24,
        aiTier: Math.min(6, 1 + Math.floor(progress * 5) + (boss ? 1 : 0)),
        starGoals: {
          position: boss ? 1 : (n <= 6 ? 3 : n <= 18 ? 2 : 1),
          coinPct: Math.min(0.75, 0.40 + progress * 0.35),
          timeFactor: 0.92 + progress * 0.25
        },
        rewardScale: 1 + wi * 0.5 + i * 0.06
      });
    });
  });
  return levels;
}
export const LEVELS = levelTable();
export function getLevel(id) { return LEVELS.find(l => l.id === id) || LEVELS[0]; }

// Target total race time (seconds) for the time star goal.
// layout.pace reflects how technical the circuit is (measured
// from AI simulation); reverse layouts run slightly slower.
export function levelTargetTime(level, trackLength) {
  const avgSpeed = 23 + (level.id - 1) * 0.32;   // m/s expected average
  const layout = getWorld(level.world).layouts[level.layout];
  const pace = (layout.pace || 1) * (level.reverse ? 0.95 : 1);
  return (trackLength * level.laps) / (avgSpeed * level.starGoals.timeFactor * pace);
}

// ------------------------------------------------------------
// Rewards, XP, difficulty
// ------------------------------------------------------------
export const POSITION_COINS = [500, 300, 150, 50, 50, 50];
export const BOSS_WIN_COINS = 800;
export const BOSS_LOSE_COINS = 100;
export const GEM_COIN_VALUE = 10;

export const DIFFICULTIES = {
  easy:   { label: 'Easy',   aiSpeed: 0.92, aiSkill: 0.55, aiMistake: 0.030 },
  medium: { label: 'Medium', aiSpeed: 1.0,  aiSkill: 0.75, aiMistake: 0.015 },
  hard:   { label: 'Hard',   aiSpeed: 1.06, aiSkill: 0.92, aiMistake: 0.006 }
};

export const NITRO = { capacity: 100, drainPerSecond: 34, refillPerSecond: 7.5, startAmount: 60 };
export const COMBO_WINDOW = 1.0;               // seconds between coins
export const COMBO_MULTIPLIERS = [1, 2, 3, 5]; // by combo tier

// XP needed to go from playerLevel to playerLevel+1 (cap 50).
export function xpForNextLevel(playerLevel) {
  return 120 + (playerLevel - 1) * 70;
}
export function levelUpReward(playerLevel) {
  return { coins: 150 + playerLevel * 30, gems: playerLevel % 5 === 0 ? 5 : 0 };
}

// ------------------------------------------------------------
// Achievements. `metric` keys live in save.stats (or derived).
// ------------------------------------------------------------
export const ACHIEVEMENTS = [
  { id: 'coins100',    name: 'Coin Rookie',    desc: 'Collect 100 coins on track',     metric: 'coinsCollected', target: 100,   reward: { coins: 200 } },
  { id: 'coins1000',   name: 'Coin Hunter',    desc: 'Collect 1,000 coins on track',   metric: 'coinsCollected', target: 1000,  reward: { coins: 800 } },
  { id: 'coins5000',   name: 'Coin Legend',    desc: 'Collect 5,000 coins on track',   metric: 'coinsCollected', target: 5000,  reward: { coins: 2500, gems: 10 } },
  { id: 'gems25',      name: 'Gem Seeker',     desc: 'Collect 25 blue gems',           metric: 'gemsCollected',  target: 25,    reward: { coins: 600 } },
  { id: 'win1',        name: 'First Victory',  desc: 'Win your first race',            metric: 'racesWon',       target: 1,     reward: { coins: 250 } },
  { id: 'win10',       name: 'Champion',       desc: 'Win 10 races',                   metric: 'racesWon',       target: 10,    reward: { coins: 1200 } },
  { id: 'win30',       name: 'Unstoppable',    desc: 'Win 30 races',                   metric: 'racesWon',       target: 30,    reward: { coins: 3000, gems: 15 } },
  { id: 'finish25',    name: 'Road Warrior',   desc: 'Finish 25 races',                metric: 'racesFinished',  target: 25,    reward: { coins: 700 } },
  { id: 'boss1',       name: 'Boss Slayer',    desc: 'Beat a boss rival',              metric: 'bossWins',       target: 1,     reward: { coins: 1000, gems: 5 } },
  { id: 'boss3',       name: 'King of the Road',desc: 'Beat all 3 boss rivals',        metric: 'bossWins',       target: 3,     reward: { coins: 4000, gems: 20 } },
  { id: 'stars30',     name: 'Star Collector', desc: 'Earn 30 stars',                  metric: 'starsTotal',     target: 30,    reward: { coins: 1500 } },
  { id: 'stars90',     name: 'Perfect Driver', desc: 'Earn all 90 stars',              metric: 'starsTotal',     target: 90,    reward: { coins: 6000, gems: 30 } },
  { id: 'cars3',       name: 'Garage Builder', desc: 'Own 3 cars',                     metric: 'carsOwned',      target: 3,     reward: { coins: 500 } },
  { id: 'cars6',       name: 'Dream Garage',   desc: 'Own all 6 cars',                 metric: 'carsOwned',      target: 6,     reward: { coins: 3000, gems: 15 } },
  { id: 'upgrades25',  name: 'Tuner',          desc: 'Buy 25 upgrades',                metric: 'upgradesBought', target: 25,    reward: { coins: 900 } },
  { id: 'maxcar',      name: 'Maxed Out',      desc: 'Max out every stat on one car',  metric: 'maxedCars',      target: 1,     reward: { coins: 2500, gems: 10 } },
  { id: 'combo5',      name: 'Combo Master',   desc: 'Reach a x5 coin combo',          metric: 'bestComboTier',  target: 3,     reward: { coins: 400 } },
  { id: 'dist100',     name: 'Long Haul',      desc: 'Drive 100 km total',             metric: 'distanceKm',     target: 100,   reward: { coins: 1000 } }
];

// Daily spin wheel prizes (index = wheel segment).
export const SPIN_PRIZES = [
  { label: '50',   coins: 50 },  { label: '150',  coins: 150 },
  { label: '2 💎', gems: 2 },   { label: '300',  coins: 300 },
  { label: '100',  coins: 100 }, { label: '500',  coins: 500 },
  { label: '5 💎', gems: 5 },   { label: '250',  coins: 250 }
];
