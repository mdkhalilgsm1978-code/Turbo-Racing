// ============================================================
// Turbo Racing — game configuration
// Cars, tracks, difficulty and tuning constants live here so
// they are easy to tweak in one place.
// ============================================================

export const GAME_VERSION = '1.0.0';
export const GITHUB_REPO = 'mdkhalilgsm1978-code/Turbo-Racing';

// ------------------------------------------------------------
// Cars. Stats are 0..1 for the menu bars; the physics values
// (topSpeed in m/s, enginePower, grip, steer) drive the feel.
// price 0 = unlocked from the start.
// ------------------------------------------------------------
export const CARS = [
  {
    id: 'falcon',
    name: 'Falcon GT',
    description: 'Balanced starter car. Easy to drive, forgiving in corners.',
    price: 0,
    bodyStyle: 'sport',
    stats: { speed: 0.55, acceleration: 0.55, handling: 0.75 },
    physics: {
      topSpeed: 46,        // m/s  (~166 km/h)
      enginePower: 10000,  // forward force
      brakePower: 15000,
      reverseSpeed: 12,
      grip: 9.5,           // lateral grip (higher = less sliding)
      steerRate: 2.35,     // max yaw speed rad/s
      mass: 950,
      nitroPower: 7500
    },
    colors: [
      { name: 'Crimson', body: 0xd7263d, accent: 0x1a1a1a },
      { name: 'Ocean', body: 0x1b6fd1, accent: 0xf2f2f2 },
      { name: 'Solar', body: 0xf5b301, accent: 0x1a1a1a }
    ]
  },
  {
    id: 'viper',
    name: 'Viper R',
    description: 'Faster and sharper, but the rear end loves to slide.',
    price: 1500,
    bodyStyle: 'muscle',
    stats: { speed: 0.75, acceleration: 0.72, handling: 0.58 },
    physics: {
      topSpeed: 54,        // ~194 km/h
      enginePower: 12200,
      brakePower: 16500,
      reverseSpeed: 13,
      grip: 7.6,
      steerRate: 2.55,
      mass: 1020,
      nitroPower: 9200
    },
    colors: [
      { name: 'Venom', body: 0x2ecc40, accent: 0x111111 },
      { name: 'Midnight', body: 0x23232e, accent: 0x9b5de5 },
      { name: 'Ember', body: 0xe85d04, accent: 0x1a1a1a }
    ]
  },
  {
    id: 'titan',
    name: 'Titan X',
    description: 'Top-tier hypercar. Brutal acceleration, huge top speed.',
    price: 4000,
    bodyStyle: 'hyper',
    stats: { speed: 0.95, acceleration: 0.92, handling: 0.68 },
    physics: {
      topSpeed: 63,        // ~227 km/h
      enginePower: 14200,
      brakePower: 19000,
      reverseSpeed: 14,
      grip: 8.6,
      steerRate: 2.7,
      mass: 900,
      nitroPower: 11500
    },
    colors: [
      { name: 'Arctic', body: 0xf4f6f8, accent: 0x00b4d8 },
      { name: 'Royal', body: 0x5a189a, accent: 0xffd60a },
      { name: 'Carbon', body: 0x151515, accent: 0xff2e63 }
    ]
  }
];

// ------------------------------------------------------------
// Tracks. `points` are [x, z] control points of a closed loop;
// a Catmull-Rom spline smooths them into the racing line.
// `width` is the drivable road width in metres.
// ------------------------------------------------------------
export const TRACKS = [
  {
    id: 'city',
    name: 'City Circuit',
    description: 'Downtown street circuit between the towers.',
    price: 0,
    theme: 'city',
    width: 16,
    sky: 0x87b5e0,
    fog: 0xa8c6e4,
    fogNear: 180,
    fogFar: 720,
    ground: 0x3d4451,
    road: 0x2b2f36,
    sunColor: 0xfff2d9,
    sunIntensity: 2.6,
    ambientIntensity: 0.75,
    points: [
      [0, -150], [70, -148], [120, -120], [128, -60], [96, -18],
      [110, 38], [150, 78], [138, 132], [80, 152], [24, 128],
      [-8, 158], [-66, 150], [-118, 112], [-104, 52], [-140, 6],
      [-128, -58], [-78, -92], [-58, -138]
    ]
  },
  {
    id: 'desert',
    name: 'Desert Dash',
    description: 'Fast, flowing corners under a burning sun.',
    price: 1200,
    theme: 'desert',
    width: 18,
    sky: 0xf6c177,
    fog: 0xf2c99a,
    fogNear: 200,
    fogFar: 820,
    ground: 0xd9a45b,
    road: 0x4a4238,
    sunColor: 0xffe3b3,
    sunIntensity: 2.9,
    ambientIntensity: 0.8,
    points: [
      [0, -190], [95, -178], [168, -120], [182, -38], [128, 22],
      [158, 96], [112, 168], [28, 186], [-42, 148], [-96, 176],
      [-168, 128], [-150, 44], [-196, -18], [-168, -104], [-92, -150]
    ]
  },
  {
    id: 'snow',
    name: 'Snow Peak',
    description: 'Technical mountain loop. Watch the icy corners.',
    price: 2500,
    theme: 'snow',
    width: 17,
    sky: 0xcfe4f7,
    fog: 0xdcecf8,
    fogNear: 150,
    fogFar: 640,
    ground: 0xeef4fa,
    road: 0x39424e,
    sunColor: 0xffffff,
    sunIntensity: 2.4,
    ambientIntensity: 0.9,
    points: [
      [0, -145], [68, -138], [104, -92], [82, -42], [112, 8],
      [92, 64], [134, 108], [96, 154], [28, 142], [-16, 168],
      [-84, 146], [-118, 92], [-92, 36], [-128, -16], [-110, -80],
      [-56, -108], [-46, -146]
    ]
  }
];

// ------------------------------------------------------------
// Difficulty: scales AI pace and mistakes.
// ------------------------------------------------------------
export const DIFFICULTIES = {
  easy:   { label: 'Easy',   aiSpeed: 0.80, aiSkill: 0.55, aiMistake: 0.030 },
  medium: { label: 'Medium', aiSpeed: 0.90, aiSkill: 0.75, aiMistake: 0.015 },
  hard:   { label: 'Hard',   aiSpeed: 0.99, aiSkill: 0.92, aiMistake: 0.006 }
};

export const RACE_LAPS = 3;
export const AI_COUNT = 5;

// Coins awarded by finishing position (1st .. 6th) in race mode.
export const COIN_REWARDS = [500, 380, 300, 220, 160, 120];

// Nitro tuning.
export const NITRO = {
  capacity: 100,
  drainPerSecond: 34,
  refillPerSecond: 7.5,
  startAmount: 60
};

export function getCar(id) {
  return CARS.find(c => c.id === id) || CARS[0];
}
export function getTrack(id) {
  return TRACKS.find(t => t.id === id) || TRACKS[0];
}
