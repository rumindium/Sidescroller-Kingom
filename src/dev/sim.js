// Development-only balance harness.
//
// It runs the *real* GameScene (same entities, same combat) with the render
// loop detached, so a whole night resolves in well under a second. Nothing
// here ships: GameScene imports it behind `import.meta.env.DEV`.
//
// Console usage:
//   __sim.runNight({ day: 8, walls: 3, wallLevel: 2, towers: 2, archers: 6 })
//   __sim.sweep([1, 3, 5, 8, 11, 15])
//   __sim.reset()

import { CROWN_MAX, KEEP_X, SITE_LAYOUT, planWave } from '../config.js';

const STEP_MS = 50;
const NIGHT_SECONDS = 39; // stop just before dawn so metrics describe the fight

const WALL_SITES = SITE_LAYOUT.filter((s) => s.kind === 'wall').map((s) => s.index);
const TOWER_SITES = SITE_LAYOUT.filter((s) => s.kind === 'tower').map((s) => s.index);
const FARM_SITES = SITE_LAYOUT.filter((s) => s.kind === 'farm').map((s) => s.index);

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Phaser's TweenManager derives its delta from Date.now(), not from the game
// loop timestamp. Without re-basing it, fast-forwarded frames leave every
// tween (arrows, hit flashes) frozen.
function resetTweenClock(scene) {
  const tm = scene.tweens;
  const now = Date.now();
  tm.startTime = now;
  tm.prevTime = now;
  tm.nextTime = 0;
  tm.time = 0;
}

function destroyTransient(scene) {
  scene.children.list.slice().forEach((obj) => {
    const key = obj.texture && obj.texture.key;
    if (key === 'arrow' || obj.type === 'Arc') obj.destroy();
  });
}

export function installSim(scene) {
  const game = scene.game;

  function resetWorld() {
    // setPaused resumes tweens and the clock; skipping it leaves arrows frozen
    // whenever a modal paused the game before the harness ran.
    scene.setPaused(false);
    scene.over = false;
    scene.won = false;
    scene.isNight = false;
    scene.phase = 'day';
    scene.phaseT = 0;
    scene.nightFactor = 0;
    scene.nightTarget = 0;
    scene.nightElapsed = 0;
    scene.wave = [];

    scene.tweens.killAll();
    scene.enemies.slice().forEach((e) => e.destroy());
    scene.enemies = [];
    scene.groundCoins.slice().forEach((c) => {
      c.dead = true;
      c.sprite.destroy();
    });
    scene.groundCoins = [];
    scene.villagers.slice().forEach((v) => v.destroy());
    scene.villagers = [];
    scene.vagrants.slice().forEach((v) => v.destroy());
    scene.vagrants = [];
    scene.buildings.slice().forEach((b) => {
      const site = scene.siteAt(b.side, b.index);
      if (site) site.building = null;
      b.sprite.destroy();
    });
    scene.buildings = [];
    scene.prisoners.slice().forEach((p) => p.destroy());
    scene.prisoners = [];
    scene.sites.forEach((site) => {
      site.ruin = null;
      if (site.ruinSprite) {
        site.ruinSprite.destroy();
        site.ruinSprite = null;
      }
    });
    destroyTransient(scene);

    scene.keep.level = 0;
    scene.keepSprite.clearTint();
    scene.crown = CROWN_MAX;
    scene.kills = 0;
    scene.modifiers = { workSpeed: 1, dayLength: 1, farmBonus: 0 };
    scene.scoutDetail = false;
    scene.wavePlan = planWave(1);
    scene.capturedTotal = 0;
    scene.captivesLost = 0;
    scene.thiefStolen = 0;
    scene.farmRaids = 0;
    scene.chargesDefused = 0;
    scene.toastKeys.clear();
    scene.monarch.x = KEEP_X;
    scene.refreshSites();
    scene.refreshKeep();
    scene.refreshHud(true);
  }

  function buildLoadout({ wallLevel = 1, walls = 0, towers = 0, archers = 0, farms = 0, farmers = 0, builders = 0 }) {
    for (const side of [-1, 1]) {
      WALL_SITES.slice(0, walls).forEach((index) => {
        const site = scene.siteAt(side, index);
        if (site) scene.buildAt(site, 'wall', wallLevel, true);
      });
      TOWER_SITES.slice(0, towers).forEach((index) => {
        const site = scene.siteAt(side, index);
        if (site) scene.buildAt(site, 'tower', 1, true);
      });
      FARM_SITES.slice(0, farms).forEach((index) => {
        const site = scene.siteAt(side, index);
        if (site) scene.buildAt(site, 'farm', 1, true);
      });

      const perSide = side < 0 ? Math.ceil(archers / 2) : Math.floor(archers / 2);
      for (let i = 0; i < perSide; i += 1) {
        scene.spawnVillager('archer', scene.siteAt(side, WALL_SITES[0]).x - side * (30 + i * 12), true);
      }

      for (let i = 0; i < farmers; i += 1) {
        scene.spawnVillager('farmer', KEEP_X + side * (60 + i * 16), true);
      }

      for (let i = 0; i < builders; i += 1) {
        scene.spawnVillager('builder', KEEP_X + side * (30 + i * 14), true);
      }
    }
    scene.refreshSites();
  }

  function defenceHp() {
    return scene.buildings
      .filter((b) => b.kind === 'wall' || b.kind === 'tower')
      .reduce((sum, b) => sum + Math.max(0, b.hp), 0);
  }

  function runNight(options = {}) {
    const {
      day = 1,
      seed = 7,
      seconds = NIGHT_SECONDS,
      wallLevel = 1,
      walls = 1,
      towers = 0,
      archers = 1,
      farms = 0,
      farmers = 0,
      builders = 0,
    } = options;

    resetWorld();
    scene.day = day;
    scene.coins = 20;
    // The plan is made at dawn in the real loop; the harness has to do it too.
    scene.wavePlan = planWave(day);
    scene.refreshScout();
    buildLoadout({ wallLevel, walls, towers, archers, farms, farmers, builders });

    const toast = scene.ui.toast;
    scene.ui.toast = () => {};

    const hpStart = defenceHp();
    let minHp = hpStart;
    let firstStrike = null;
    let breach = null;
    const wallsAtStart = scene.buildings.filter((b) => b.kind === 'wall' || b.kind === 'tower').length;
    const killStart = scene.kills;

    scene.startNight();
    const wave = scene.wave.length;
    const posted = scene.villagers.filter((v) => v.role === 'archer' && v.post).length;

    const wasRunning = game.loop.running;
    if (wasRunning) game.loop.sleep();

    const originalRandom = Math.random;
    Math.random = mulberry32(seed);
    const originalDateNow = Date.now;
    let simNow = originalDateNow();
    Date.now = () => simNow;
    resetTweenClock(scene);
    let t = performance.now();
    const steps = Math.round((seconds * 1000) / STEP_MS);
    const startedAt = performance.now();
    try {
      for (let i = 0; i < steps; i += 1) {
        simNow += STEP_MS;
        t += STEP_MS;
        game.loop.step(t);
        const hp = defenceHp();
        if (firstStrike === null && hp < hpStart) firstStrike = +(i * STEP_MS / 1000).toFixed(1);
        if (breach === null && scene.crown < CROWN_MAX) breach = +(i * STEP_MS / 1000).toFixed(1);
        if (hp < minHp) minHp = hp;
      }
    } finally {
      Math.random = originalRandom;
      Date.now = originalDateNow;
      resetTweenClock(scene);
      scene.ui.toast = toast;
      if (wasRunning) {
        // Our simulated clock ran ahead of wall time; resync so the real loop
        // does not see a negative delta and stall.
        game.loop.lastTime = performance.now();
        game.loop.nextFpsUpdate = performance.now() + 1000;
        game.loop.wake();
      }
    }
    const wallClock = Math.round(performance.now() - startedAt);

    const wallsEnd = scene.buildings.filter((b) => b.kind === 'wall' || b.kind === 'tower');

    return {
      day,
      wave,
      posted,
      kills: scene.kills - killStart,
      enemiesAlive: scene.enemies.filter((e) => !e.dead && e.state !== 'flee').length,
      crownLost: CROWN_MAX - scene.crown,
      breach,
      firstStrike,
      hpStart,
      hpEnd: Math.round(defenceHp()),
      hpLost: Math.round(hpStart - Math.min(minHp, hpStart)),
      structuresLost: wallsAtStart - wallsEnd.length,
      raids: scene.farmRaids,
      captures: scene.capturedTotal,
      stolen: scene.thiefStolen,
      defused: scene.chargesDefused,
      wallsEnd: wallsEnd.map((b) => `${b.side > 0 ? 'E' : 'W'}:${b.kind === 'wall' ? `wall${b.level}` : 'tower'}:${Math.round(b.hp)}`),
      coins: scene.coins,
      rtf: wallClock,
    };
  }

  // Two rough player personas: what a cautious run and a committed run can
  // plausibly field on a given day. Used to see whether the curve is fair.
  function profile(day, kind) {
    if (kind === 'lean') {
      return {
        wallLevel: day >= 10 ? 2 : 1,
        walls: Math.min(3, 1 + Math.floor(day / 4)),
        towers: day >= 5 ? 1 : 0,
        archers: Math.min(9, 1 + Math.floor(day / 2)),
        farms: day >= 3 ? 1 : 0,
      };
    }
    return {
      wallLevel: day >= 10 ? 3 : day >= 4 ? 2 : 1,
      walls: Math.min(3, 1 + Math.floor(day / 3)),
      towers: day >= 4 ? 2 : 1,
      archers: Math.min(12, 2 + Math.floor(day / 1.5)),
      farms: 2,
    };
  }

  function sweep(days = [1, 3, 5, 8, 11, 15], seeds = [11, 23]) {
    const rows = [];
    for (const day of days) {
      for (const kind of ['lean', 'solid']) {
        for (const seed of seeds) {
          const result = runNight({ day, seed, ...profile(day, kind) });
          rows.push({ profile: kind, ...result });
        }
      }
    }
    return rows;
  }

  const api = {
    runNight,
    sweep,
    profile,
    reset() {
      resetWorld();
      scene.day = 1;
      scene.coins = 9;
      scene.refreshHud(true);
    },
  };

  window.__sim = api;
  return api;
}
