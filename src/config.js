// Central tuning for Sidescroller Kingdom.
// Everything the balance depends on lives here so the game can be re-tuned in one place.

export const GAME_W = 960;
export const GAME_H = 540;
export const GROUND_Y = 432;
export const WORLD_W = 2500;
export const KEEP_X = 1250;

export const DAY_MS = 60000;
export const NIGHT_MS = 40000;
export const CROWN_MAX = 5;

// Sites are mirrored on both sides of the keep.
// The wall sites (index 1, 3, 5) push the frontier outward when they are completed.
export const SITE_LAYOUT = [
  { index: 0, dist: 150, kind: 'tower' },
  { index: 1, dist: 280, kind: 'wall' },
  { index: 2, dist: 380, kind: 'farm' },
  { index: 3, dist: 560, kind: 'wall' },
  { index: 4, dist: 640, kind: 'tower' },
  { index: 5, dist: 780, kind: 'wall' },
];

export const CAMP_DIST = 940;
export const PORTAL_DIST = 1060;

export const COSTS = {
  wall: 4,
  tower: 8,
  farm: 5,
  wallUpgrade: { 2: 6, 3: 10 },
  keep: { 1: 10, 2: 16 },
  recruit: { builder: 2, archer: 3, farmer: 2 },
  // Rubble left by a lost structure must be cleared before the site can be
  // rebuilt. Losing a wall therefore costs coin as well as time.
  clearRuin: 2,
};

export const ECON = {
  startCoins: 9,
  purse: [10, 14, 18],
  tributeBase: 2,
  farmInterval: 22,
  farmSlots: 2,
  groundCoinCap: 40,
  vagrantEvery: 16,
  vagrantCap: 5,
};

export const WALL_HP = { 1: 110, 2: 240, 3: 420 };
export const TOWER_HP = 120;
export const FARM_HP = 60;

// `behaviour` drives the AI branch in entities.js:
//   siege   – walks to the frontier and hacks at it.
//   thief   – slips past walls, steals coin, runs for the portal.
//   climber – vaults the outermost wall instead of breaking it.
//   sapper  – plants a fused charge on the wall.
export const ENEMY_TYPES = {
  shade: {
    hp: 26,
    hpPerDay: 5,
    speed: 94,
    damage: 8,
    label: 'Shade',
    behaviour: 'siege',
    threat: 2,
    blurb: 'Rank and file of the Greed.',
  },
  brute: {
    hp: 110,
    hpPerDay: 14,
    speed: 58,
    damage: 26,
    label: 'Brute',
    behaviour: 'siege',
    threat: 8,
    blurb: 'Slow, and it hits like a falling tree.',
  },
  stalker: {
    hp: 32,
    hpPerDay: 5,
    speed: 148,
    damage: 6,
    label: 'Stalker',
    behaviour: 'siege',
    threat: 3,
    blurb: 'Runs the road in seconds.',
  },
  thief: {
    hp: 30,
    hpPerDay: 5,
    speed: 134,
    damage: 0,
    label: 'Thief',
    behaviour: 'thief',
    threat: 3,
    blurb: 'Ignores walls. Steals coin and flees.',
  },
  climber: {
    hp: 46,
    hpPerDay: 7,
    speed: 86,
    damage: 10,
    label: 'Climber',
    behaviour: 'climber',
    threat: 5,
    blurb: 'Vaults your outermost wall.',
  },
  sapper: {
    hp: 74,
    hpPerDay: 9,
    speed: 52,
    damage: 14,
    label: 'Sapper',
    behaviour: 'sapper',
    threat: 9,
    blurb: 'Plants a charge. Kill it or lose the wall.',
  },
};

// Raiding, capture and siege-charge tuning.
export const RAID = {
  raidDamage: 20,
  raidLoot: 2,
  ransom: 4,
  climbTime: 0.9,
  fuse: 2.4,
  blastBase: 90,
  blastPerDay: 7,
  bombRadius: 26,
};

export const AGES = [
  { day: 1, name: 'Age I', title: 'First Fires', unlock: 'Walls, towers and farms' },
  { day: 4, name: 'Age II', title: 'Stone & Mortar', unlock: 'Stone wall upgrades' },
  { day: 7, name: 'Age III', title: 'The Long Watch', unlock: 'Fortified walls' },
  { day: 10, name: 'Age IV', title: 'Iron Resolve', unlock: 'Towers hold three archers' },
  { day: 14, name: 'Age V', title: 'Kingdom Endures', unlock: 'The siege breaks' },
];

export function ageIndexForDay(day) {
  let index = 0;
  AGES.forEach((age, i) => {
    if (day >= age.day) index = i;
  });
  return index;
}

export function maxWallLevel(day) {
  const age = ageIndexForDay(day);
  if (age >= 2) return 3;
  if (age >= 1) return 2;
  return 1;
}

export function towerCapacity(day) {
  return ageIndexForDay(day) >= 3 ? 3 : 2;
}

export function wallCapacity() {
  return 2;
}

function emptyPlan(day) {
  return {
    day,
    entries: [],
    totals: {},
    count: 0,
    threat: 0,
    flanks: 'none',
  };
}

// Builds a night's wave once, at dawn, so the scout report and the actual
// assault describe the same thing. Returns entries plus a threat estimate.
export function planWave(day, rng = Math.random) {
  if (day <= 1) return emptyPlan(day);

  const shades = 1 + Math.floor((day - 2) * 0.75);
  const brutes = day >= 5 ? Math.floor((day - 3) / 2) : 0;
  const stalkers = day >= 9 ? Math.floor((day - 7) / 3) : 0;
  const thieves = day >= 6 ? 1 + Math.floor((day - 6) / 3) : 0;
  const climbers = day >= 8 ? 1 + Math.floor((day - 8) / 4) : 0;
  const sappers = day >= 10 ? 1 + Math.floor((day - 10) / 3) : 0;

  // Light raiders first, the siege last. Thieves come early so the purse is
  // already thin when the heavies arrive.
  const order = [];
  const push = (type, n) => {
    for (let i = 0; i < n; i += 1) order.push(type);
  };
  push('thief', thieves);
  push('shade', shades);
  push('stalker', stalkers);
  push('climber', climbers);
  push('brute', brutes);
  push('sapper', sappers);

  const bothSides = day >= 4;
  const firstSide = rng() < 0.5 ? -1 : 1;
  const sides = bothSides ? [-1, 1] : [firstSide];

  // Keep the whole wave inside the night however large it grows. A tight gap
  // makes the wave arrive as a siege rather than a queue of duels.
  const gap = Math.min(1.5, 22 / Math.max(order.length, 1));

  const entries = order.map((type, i) => ({
    type,
    side: sides[i % sides.length],
    delay: 1.5 + i * gap,
    behaviour: ENEMY_TYPES[type].behaviour,
  }));

  const totals = {};
  let threat = 0;
  for (const entry of entries) {
    totals[entry.type] = (totals[entry.type] || 0) + 1;
    threat += ENEMY_TYPES[entry.type].threat;
  }

  return {
    day,
    entries,
    totals,
    count: entries.length,
    threat,
    flanks: !bothSides ? (firstSide < 0 ? 'west' : 'east') : 'both',
  };
}

// Kept for callers that only want the spawn list (the balance harness).
export function waveForDay(day) {
  return planWave(day).entries;
}
