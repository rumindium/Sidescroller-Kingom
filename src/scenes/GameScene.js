import Phaser from 'phaser';
import {
  GAME_W,
  GAME_H,
  GROUND_Y,
  WORLD_W,
  KEEP_X,
  DAY_MS,
  NIGHT_MS,
  CROWN_MAX,
  SITE_LAYOUT,
  CAMP_DIST,
  PORTAL_DIST,
  COSTS,
  ECON,
  WALL_HP,
  TOWER_HP,
  FARM_HP,
  RAID,
  ENEMY_TYPES,
  AGES,
  ageIndexForDay,
  maxWallLevel,
  towerCapacity,
  wallCapacity,
  planWave,
} from '../config.js';
import { Enemy, GroundCoin, Prisoner, Vagrant, Villager } from '../entities.js';
import { loadSave, saveGame, clearSave } from '../save.js';
import { UI } from '../ui.js';
import { AudioEngine } from '../audio.js';
import { buildReport, reportLine } from '../scout.js';
import {
  createChronicle,
  logChronicle,
  chronicleMarkup,
  describeBuild,
  describeUpgrade,
  describeLoss,
  describeClear,
  describeCapture,
  describeRansom,
  describeTheft,
  describeDawn,
} from '../chronicle.js';
import {
  createDecreeState,
  issueDecree,
  recordDecree,
  decreeLine,
  decreeMarkup,
  serializeDecree,
  restoreDecree,
} from '../decrees.js';
import {
  DEFAULT_MODIFIERS,
  MERCHANT,
  merchantText,
  isEventDay,
  pickEvent,
} from '../events.js';

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = Phaser.Math.Clamp;

const BUILD_NAMES = {
  wall: ['Palisade', 'Stone Wall', 'Fortified Wall'],
  tower: ['Watchtower', 'Watchtower', 'Watchtower'],
  farm: ['Farm plot', 'Farm plot', 'Farm plot'],
};

const TEXT_STYLE = {
  fontFamily: 'Inter, Segoe UI, system-ui, sans-serif',
  fontSize: '10px',
  color: '#dbe4ff',
};

const COIN_STYLE = {
  fontFamily: 'Inter, Segoe UI, system-ui, sans-serif',
  fontSize: '11px',
  color: '#f4c542',
  fontStyle: 'bold',
};

export class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  create() {
    this.worldW = WORLD_W;
    this.day = 1;
    this.coins = ECON.startCoins;
    this.crown = CROWN_MAX;
    this.kills = 0;
    this.won = false;
    this.phase = 'day';
    this.phaseT = 0;
    this.isNight = false;
    this.nightFactor = 0;
    this.nightTarget = 0;
    this.paused = true;
    this.over = false;
    this.role = 'builder';

    this.buildings = [];
    this.sites = [];
    this.villagers = [];
    this.vagrants = [];
    this.groundCoins = [];
    this.enemies = [];
    this.wave = [];
    this.nightElapsed = 0;
    this.vagrantTimer = 8;
    this.hudTimer = 0;
    this.interaction = null;
    this.keep = { level: 0, upgradedAt: 0 };
    this.elapsed = 0;

    // Content-pack state: audio, captives, ruins, day modifiers and the
    // planned (and therefore scoutable) wave for the coming night.
    this.audio = new AudioEngine();
    this.prisoners = [];
    this.modifiers = { ...DEFAULT_MODIFIERS };
    this.wavePlan = planWave(1);
    this.scoutReport = buildReport(this.wavePlan, false);
    this.scoutDetail = false;
    this.lastEventId = null;
    this.toastKeys = new Map();
    this.capturedTotal = 0;
    this.captivesLost = 0;
    this.thiefStolen = 0;
    this.farmRaids = 0;
    this.chargesDefused = 0;

    // The run's own memory, and the standing order for the current day.
    this.chronicle = createChronicle();
    this.decrees = createDecreeState();

    this.cameras.main.setBackgroundColor(0x070b1a);
    this.cameras.main.setBounds(0, 0, WORLD_W, GAME_H);

    this.buildWorld();
    this.createKeep();
    this.createSites();
    this.createMonarch();
    this.createCamp();
    this.setupUI();
    this.setupInput();
    if (import.meta.env.DEV) {
      import('../dev/sim.js').then(({ installSim }) => installSim(this));
    }
    this.refreshSites();
    this.refreshKeep();
    this.refreshHud(true);
    this.issueRoyalDecree();
    this.showIntro();
  }

  /* ------------------------------------------------------------------ *
   * World construction
   * ------------------------------------------------------------------ */

  buildWorld() {
    this.sky = this.add.graphics().setScrollFactor(0).setDepth(-100);

    this.stars = [];
    const starRng = new Phaser.Math.RandomDataGenerator(['stars']);
    for (let i = 0; i < 80; i += 1) {
      const star = this.add
        .rectangle(starRng.between(0, GAME_W), starRng.between(4, 320), starRng.between(1, 2), starRng.between(1, 2), 0xffffff, 1)
        .setScrollFactor(0)
        .setDepth(-98)
        .setAlpha(0);
      star.tw = starRng.realInRange(0, Math.PI * 2);
      this.stars.push(star);
    }

    this.moon = this.add.circle(GAME_W - 180, 92, 24, 0xf6f2dc, 0).setScrollFactor(0).setDepth(-99);
    this.moonShadow = this.add.circle(GAME_W - 171, 84, 21, 0x0a1024, 0).setScrollFactor(0).setDepth(-99);
    this.sun = this.add.circle(160, 140, 26, 0xfff0c0, 0).setScrollFactor(0).setDepth(-99);

    this.hills = this.add
      .tileSprite(0, GROUND_Y - 118, GAME_W, 120, 'hills')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-90);

    this.forest = this.add
      .tileSprite(0, GROUND_Y - 96, GAME_W, 100, 'forest')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-80);

    this.ground = this.add
      .tileSprite(0, GROUND_Y, WORLD_W, GAME_H - GROUND_Y + 16, 'ground')
      .setOrigin(0, 0)
      .setDepth(-50);

    this.grass = this.add
      .tileSprite(0, GROUND_Y - 8, WORLD_W, 12, 'grass')
      .setOrigin(0, 0)
      .setDepth(-49);

    // One screen-space wash darkens the whole world at night. Tinting the
    // large Canvas tile sprites every frame is far too expensive.
    this.nightOverlay = this.add
      .rectangle(0, 0, GAME_W, GAME_H, 0x0a1030, 0)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(84);

    this.clouds = [];
    const cloudRng = new Phaser.Math.RandomDataGenerator(['clouds']);
    for (let i = 0; i < 5; i += 1) {
      const cloud = this.add
        .image(cloudRng.between(0, GAME_W), cloudRng.between(52, 150), 'cloud')
        .setScrollFactor(0)
        .setDepth(-96)
        .setAlpha(0.6)
        .setScale(cloudRng.realInRange(0.7, 1.6));
      cloud.drift = cloudRng.realInRange(3, 9);
      cloud.base = cloud.y;
      this.clouds.push(cloud);
    }

    this.scatterProps();
  }

  scatterProps() {
    const rng = new Phaser.Math.RandomDataGenerator(['boilerplate-kingdom']);
    const blocked = [
      { x: KEEP_X, r: 210 },
      { x: KEEP_X - CAMP_DIST, r: 90 },
      { x: KEEP_X + CAMP_DIST, r: 90 },
      { x: KEEP_X - PORTAL_DIST, r: 90 },
      { x: KEEP_X + PORTAL_DIST, r: 90 },
    ];
    for (const side of [-1, 1]) {
      for (const site of SITE_LAYOUT) blocked.push({ x: KEEP_X + side * site.dist, r: 74 });
    }

    for (let x = 30; x < WORLD_W - 30; x += rng.between(34, 78)) {
      if (blocked.some((b) => Math.abs(b.x - x) < b.r)) continue;
      const roll = rng.frac();
      const key = roll < 0.24 ? 'pine' : roll < 0.46 ? 'tree' : roll < 0.66 ? 'bush' : roll < 0.76 ? 'rock' : 'tuft';
      const y = GROUND_Y + rng.between(1, 10);
      const obj = this.add.image(x, y, key).setOrigin(0.5, 1).setDepth(-40).setScale(rng.realInRange(0.82, 1.14));
      if (key === 'tuft') obj.setDepth(-42);
      obj.y = GROUND_Y + 2;
    }

    // A little depth fringe along the top of the playfield.
    for (const side of [-1, 1]) {
      this.add
        .image(KEEP_X + side * (CAMP_DIST + 40), GROUND_Y + 2, 'pine')
        .setOrigin(0.5, 1)
        .setDepth(-44)
        .setScale(1.2);
    }
  }

  createKeep() {
    this.keepSprite = this.add.image(KEEP_X, GROUND_Y + 4, 'keep').setOrigin(0.5, 1).setDepth(-10);
    this.keepTorches = [];
    this.keepBanners = [];
    const banner = this.add
      .image(KEEP_X, GROUND_Y + 2, 'torch')
      .setOrigin(0.5, 1)
      .setDepth(-9)
      .setVisible(false);
    this.keepBanners.push(banner);
  }

  createSites() {
    for (const side of [-1, 1]) {
      for (const layout of SITE_LAYOUT) {
        const x = KEEP_X + side * layout.dist;
        const site = {
          side,
          index: layout.index,
          dist: layout.dist,
          kind: layout.kind,
          x,
          building: null,
          ghost: this.makeGhost(x, layout.kind),
        };
        site.ghost.container.setAlpha(0);
        this.sites.push(site);
      }
    }
  }

  makeGhost(x, kind) {
    const h = kind === 'tower' ? 78 : kind === 'wall' ? 44 : 26;
    const w = kind === 'tower' ? 36 : kind === 'wall' ? 30 : 46;
    const container = this.add.container(x, GROUND_Y).setDepth(-12);
    const rect = this.add.graphics();
    rect.lineStyle(1.5, 0x8fc7ec, 0.85);
    rect.strokeRoundedRect(-w / 2, -h, w, h, 3);
    rect.fillStyle(0x8fc7ec, 0.09);
    rect.fillRoundedRect(-w / 2, -h, w, h, 3);
    rect.lineStyle(1, 0x8fc7ec, 0.25);
    for (let i = 1; i < 4; i += 1) {
      rect.lineBetween(-w / 2 + i * (w / 4), -h + 4, -w / 2 + i * (w / 4), -4);
    }
    const name = BUILD_NAMES[kind][0];
    const label = this.add.text(0, -h - 30, name, { ...TEXT_STYLE, fontSize: '9px', color: '#a9b8de' }).setOrigin(0.5);
    const coin = this.add.image(-9, -h - 15, 'coin').setScale(0.9);
    const cost = this.add.text(2, -h - 16, `${COSTS[kind]}`, COIN_STYLE).setOrigin(0, 0.5);
    container.add([rect, label, coin, cost]);
    return { container, rect, label, coinText: cost, coin, h, w };
  }

  createMonarch() {
    this.monarch = { x: KEEP_X, t: 0, moving: false };
    this.monarchSprite = this.add.sprite(KEEP_X, GROUND_Y - 4, 'monarch').setOrigin(0.5, 1).setDepth(62);
    this.lantern = this.add
      .circle(KEEP_X, GROUND_Y - 26, 74, 0xffd98a, 0)
      .setDepth(61)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.cameras.main.startFollow(this.monarchSprite, true, 0.09, 0.09);
    this.cameras.main.setDeadzone(120, 80);
  }

  createCamp() {
    for (const side of [-1, 1]) {
      this.add.image(KEEP_X + side * CAMP_DIST, GROUND_Y + 2, 'camp').setOrigin(0.5, 1).setDepth(-20).setFlipX(side < 0);
      this.add.image(KEEP_X + side * PORTAL_DIST, GROUND_Y + 2, 'portal').setOrigin(0.5, 1).setDepth(-22).setFlipX(side < 0);
      for (let i = 0; i < 2; i += 1) {
        const v = new Vagrant(this, KEEP_X + side * CAMP_DIST + rand(-34, 34));
        this.vagrants.push(v);
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * UI + input
   * ------------------------------------------------------------------ */

  setupUI() {
    this.ui = this.registry.get('ui');
    if (!this.ui) {
      this.ui = new UI({
        onPause: () => this.togglePause(),
        onRole: (role) => this.setRole(role),
        onMute: () => this.toggleSound(),
      });
      this.registry.set('ui', this.ui);
    }
    this.ui.clearTransient();
    this.ui.setCrowns(this.crown, CROWN_MAX);
    this.ui.setRoles(this.role, this.roleCounts());
    this.ui.setAge(AGES[0].name, AGES[0].title);
    this.ui.setMuted(this.audio.muted);
    this.ui.setCaptives(this.prisoners.length);
    this.refreshScout();

    // A browser will not start audio until the player has interacted, so the
    // context is created on the first gesture rather than at boot.
    if (!this.registry.get('audioBound')) {
      this.registry.set('audioBound', true);
      const unlock = () => this.audio.unlock();
      window.addEventListener('pointerdown', unlock);
      window.addEventListener('keydown', unlock);
    }

    if (!this.registry.get('unloadBound')) {
      this.registry.set('unloadBound', true);
      window.addEventListener('beforeunload', () => {
        if (!this.over) this.save();
      });
    }
  }

  setupInput() {
    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = this.input.keyboard.addKeys('A,D,E,M,ONE,TWO,THREE,P,ESC');
    this.input.keyboard.addCapture('UP,DOWN,LEFT,RIGHT,SPACE');
  }

  setRole(role) {
    this.role = role;
    this.ui.setRoles(role, this.roleCounts());
  }

  roleCounts() {
    return {
      builder: this.villagers.filter((v) => !v.dead && v.role === 'builder').length,
      archer: this.villagers.filter((v) => !v.dead && v.role === 'archer').length,
      farmer: this.villagers.filter((v) => !v.dead && v.role === 'farmer').length,
    };
  }

  /* ------------------------------------------------------------------ *
   * Main loop
   * ------------------------------------------------------------------ */

  update(_time, delta) {
    const dt = Math.min(delta, 50) / 1000;
    this.elapsed += dt;
    this.handleHotkeys();
    this.updateSky(dt);
    this.updateParallax();

    if (!this.paused && !this.over) {
      this.updateMonarch(dt);
      this.updateClock(dt);
      this.villagers.forEach((v) => v.update(dt));
      this.prisoners.forEach((p) => p.update(dt));
      this.vagrants.forEach((v) => v.update(dt));
      this.enemies.forEach((e) => e.update(dt));
      this.updateGroundCoins();
      this.updateFarms(dt);
      this.updateVagrants(dt);
      this.updateWave(dt);
      this.updateInteraction();
      this.cleanup();
    }

    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.1;
      this.refreshHud();
    }
  }

  handleHotkeys() {
    const left = this.cursors.left.isDown || this.keys.A.isDown;
    const right = this.cursors.right.isDown || this.keys.D.isDown;
    this.pressing = { left, right };

    if (Phaser.Input.Keyboard.JustDown(this.keys.P) || Phaser.Input.Keyboard.JustDown(this.keys.ESC)) {
      this.togglePause();
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.M)) this.toggleSound();
    if (Phaser.Input.Keyboard.JustDown(this.keys.ONE)) this.setRole('builder');
    if (Phaser.Input.Keyboard.JustDown(this.keys.TWO)) this.setRole('archer');
    if (Phaser.Input.Keyboard.JustDown(this.keys.THREE)) this.setRole('farmer');
    if (!this.paused && !this.over && Phaser.Input.Keyboard.JustDown(this.keys.E)) {
      this.doInteract();
    }
  }

  updateMonarch(dt) {
    const { left, right } = this.pressing;
    const dir = (right ? 1 : 0) - (left ? 1 : 0);
    const speed = 172;
    this.monarch.moving = dir !== 0;
    if (dir !== 0) {
      this.monarch.x = clamp(this.monarch.x + dir * speed * dt, 46, WORLD_W - 46);
      this.monarchSprite.setFlipX(dir < 0);
    }
    this.monarch.t += dt;
    this.monarchSprite.x = this.monarch.x;
    this.monarchSprite.y =
      GROUND_Y - 4 - (this.monarch.moving ? Math.abs(Math.sin(this.monarch.t * 10)) * 2.2 : 0);
    this.lantern.setPosition(this.monarch.x, GROUND_Y - 26);
    this.lantern.setAlpha(this.nightFactor * 0.5);
  }

  /* ------------------------------------------------------------------ *
   * Sky, parallax, day/night
   * ------------------------------------------------------------------ */

  updateSky(dt) {
    const lerp = 1 - Math.pow(0.001, dt);
    this.nightFactor += (this.nightTarget - this.nightFactor) * lerp * 0.9;
    const nf = clamp(this.nightFactor, 0, 1);

    const dayTop = 0x74a9d0;
    const dayBottom = 0xdce8ef;
    const duskTop = 0x3b3f72;
    const duskBottom = 0xe59a72;
    const nightTop = 0x050912;
    const nightBottom = 0x1c2444;

    const mix = (a, b, t) => {
      const ca = Phaser.Display.Color.IntegerToColor(a);
      const cb = Phaser.Display.Color.IntegerToColor(b);
      const out = Phaser.Display.Color.Interpolate.ColorWithColor(ca, cb, 100, clamp(t, 0, 1) * 100);
      return Phaser.Display.Color.GetColor(Math.round(out.r), Math.round(out.g), Math.round(out.b));
    };

    let top;
    let bottom;
    if (nf < 0.45) {
      const t = nf / 0.45;
      top = mix(dayTop, duskTop, t);
      bottom = mix(dayBottom, duskBottom, t);
    } else {
      const t = (nf - 0.45) / 0.55;
      top = mix(duskTop, nightTop, t);
      bottom = mix(duskBottom, nightBottom, t);
    }

    this.sky.clear();
    const bands = 14;
    for (let i = 0; i < bands; i += 1) {
      this.sky.fillStyle(mix(top, bottom, i / (bands - 1)), 1);
      this.sky.fillRect(0, (GROUND_Y / bands) * i - 1, GAME_W, GROUND_Y / bands + 2);
    }

    const progress = clamp(this.phaseT / (this.isNight ? NIGHT_MS / 1000 : this.dayLengthSeconds()), 0, 1);
    const arcX = 90 + progress * (GAME_W - 200);
    const arcY = 170 - Math.sin(progress * Math.PI) * 118;

    this.sun.setPosition(arcX, arcY);
    this.sun.setAlpha(1 - clamp(nf * 1.4, 0, 1));
    this.moon.setPosition(GAME_W - arcX * 0.85, 170 - Math.sin(progress * Math.PI) * 96);
    this.moon.setAlpha(clamp((nf - 0.35) / 0.4, 0, 1));
    this.moonShadow.setPosition(this.moon.x + 9, this.moon.y - 8);
    this.moonShadow.setAlpha(clamp((nf - 0.35) / 0.4, 0, 1));

    const starAlpha = clamp((nf - 0.35) / 0.5, 0, 1);
    this.stars.forEach((s) => {
      s.setAlpha(starAlpha * (0.35 + 0.65 * Math.abs(Math.sin(this.elapsed * 1.4 + s.tw))));
    });

    this.clouds.forEach((c) => {
      c.x += c.drift * dt;
      if (c.x > GAME_W + 80) c.x = -80;
      c.setAlpha(0.55 - nf * 0.32);
    });

    this.nightOverlay.setAlpha(nf * 0.55);
  }

  updateParallax() {
    const cam = this.cameras.main;
    this.hills.tilePositionX = cam.scrollX * 0.16;
    this.forest.tilePositionX = cam.scrollX * 0.36;
  }

  // Daylight can be shortened by an event; the sun arc and the HUD clock read
  // this so the visual and the mechanical day stay in step.
  dayLengthSeconds() {
    return (DAY_MS / 1000) * (this.modifiers.dayLength || 1);
  }

  workSpeed() {
    return this.modifiers.workSpeed || 1;
  }

  updateClock(dt) {
    this.phaseT += dt;
    if (!this.isNight && this.phaseT >= this.dayLengthSeconds()) {
      this.startNight();
    } else if (this.isNight && this.phaseT >= NIGHT_MS / 1000) {
      this.startDawn();
    }
  }

  startNight() {
    this.isNight = true;
    this.phase = 'night';
    this.phaseT = 0;
    this.nightElapsed = 0;
    this.nightTarget = 1;

    // Captives left unransomed are carried off when the sun goes down.
    if (this.prisoners.length) {
      const lost = this.prisoners.length;
      this.captivesLost += lost;
      this.prisoners.forEach((p) => p.destroy());
      this.prisoners = [];
      this.ui.setCaptives(0);
      this.ui.toast(
        `${lost} captive${lost > 1 ? 's were' : ' was'} taken into the dark. Ransom them sooner.`,
        'danger',
        4400,
      );
      this.audio.play('prisoner');
    }

    const plan = this.wavePlan && this.wavePlan.day === this.day ? this.wavePlan : planWave(this.day);
    this.wave = plan.entries.map((w) => ({ ...w, spawned: false }));
    this.deployArchers();
    this.audio.setAmbience(true);
    this.audio.play('night');

    if (this.wave.length === 0) {
      this.ui.toast('The woods are quiet. The Greed have not found you yet.', 'good', 4200);
    } else {
      const raiders = this.wave.filter((w) => w.behaviour !== 'siege').length;
      const note = raiders ? ` · ${raiders} raider${raiders > 1 ? 's' : ''} among them` : '';
      this.ui.toast(`Night ${this.day} — ${this.wave.length} of the Greed approach${note}.`, 'danger', 4200);
    }
  }

  startDawn() {
    this.isNight = false;
    this.phase = 'day';
    this.phaseT = 0;
    this.nightTarget = 0;
    this.enemies.forEach((e) => {
      if (e.alive || e.state === 'attack') e.state = 'flee';
    });

    const previousAge = ageIndexForDay(this.day);
    this.day += 1;

    this.villagers.forEach((v) => {
      v.post = null;
      v.slotOffset = 0;
      v.standY = GROUND_Y;
    });
    this.deployFarmers();

    const tribute = ECON.tributeBase + this.keep.level;
    for (let i = 0; i < tribute; i += 1) {
      this.spawnCoin(KEEP_X + (i - (tribute - 1) / 2) * 16 + rand(-2, 2));
    }

    // A new day resets the weather of the last one and plans the next night.
    // Scouting is bought again each dawn from the `scouts` event.
    this.modifiers = { ...DEFAULT_MODIFIERS };
    this.scoutDetail = false;
    this.wavePlan = planWave(this.day);
    this.refreshScout();
    this.audio.setAmbience(false);
    this.audio.play('dawn');

    this.ui.toast(`Dawn on Day ${this.day}. Tribute collected at the keep.`, 'good', 4200);
    const nextAge = ageIndexForDay(this.day);
    if (nextAge > previousAge) {
      const age = AGES[nextAge];
      this.ui.toast(`${age.name} — ${age.title}. ${age.unlock} unlocked.`, 'good', 5200);
      this.refreshSites();
    }
    this.refreshKeep();
    this.issueRoyalDecree();
    this.recordChronicle(
      describeDawn({
        day: this.day,
        structures: this.buildings.length,
        subjects: this.villagers.length,
        crown: this.crown,
      }),
      this.crown <= 2 ? 'danger' : 'good',
    );
    this.save();

    this.runDayEvent();

    if (this.wavePlan.count > 0) {
      window.setTimeout(() => {
        if (!this.over) this.ui.toast(reportLine(this.scoutReport), 'good', 5000);
      }, 900);
    }

    if (this.day > 15 && !this.won) {
      this.won = true;
      this.showVictory();
    }
  }

  /* ------------------------------------------------------------------ *
   * Daytime events and scouting
   * ------------------------------------------------------------------ */

  runDayEvent() {
    if (this.over || !isEventDay()) return;
    const event = pickEvent({ day: this.day, lastId: this.lastEventId });
    if (!event) return;
    this.lastEventId = event.id;
    const result = event.apply(this);
    if (!result || result.modal) return;
    this.audio.play('event');
    const label = result.kind === 'danger' ? 'Ill news' : result.kind === 'good' ? 'Good news' : 'A visitor';
    this.ui.eventCard({ kicker: `Day ${this.day} · ${label}`, title: result.title, text: result.text, kind: result.kind });
  }

  /* ------------------------------------------------------------------ *
   * Royal decrees and the chronicle
   * ------------------------------------------------------------------ */

  // A plain snapshot of what the kingdom owns, so a decree can decide whether
  // it is worth issuing today at all.
  decreeContext() {
    const counts = this.roleCounts();
    return {
      day: this.day,
      walls: this.buildings.filter((b) => b.kind === 'wall').length,
      towers: this.buildings.filter((b) => b.kind === 'tower').length,
      farms: this.buildings.filter((b) => b.kind === 'farm').length,
      ruins: this.sites.filter((site) => site.ruin).length,
      prisoners: this.prisoners.filter((p) => !p.dead).length,
      keepLevel: this.keep.level,
      maxWallLevel: maxWallLevel(this.day),
      villagers: { ...counts, total: counts.builder + counts.archer + counts.farmer },
    };
  }

  issueRoyalDecree() {
    const decree = issueDecree(this.decrees, this.decreeContext());
    if (!decree) return;
    this.recordChronicle(`Decree issued — ${decree.title}.`, 'neutral');
    this.ui.toast(`Royal decree — ${decree.title}: ${decree.text}`, 'good', 5600);
    this.audio.play('event');
  }

  // Decrees are advanced by the events the scene already produces, never by
  // their own timers, so what the order asks for is what the game does.
  advanceDecree(kind, amount = 1) {
    const result = recordDecree(this.decrees, kind, amount);
    if (!result.completed) return false;
    const decree = result.decree;
    // Coin that no longer fits in the purse is dropped at the keep gate rather
    // than quietly lost to a full purse.
    const leftover = this.addCoins(decree.reward);
    for (let i = 0; i < leftover; i += 1) this.spawnCoin(KEEP_X + rand(-22, 22));
    const text = `Decree fulfilled — ${decree.title}. +${decree.reward} coin.`;
    this.recordChronicle(text, 'good');
    this.ui.toast(text, 'good', 4200);
    this.sparkle(KEEP_X, GROUND_Y - 40, 0xffe9a3, 8);
    this.refreshHud(true);
    return true;
  }

  recordChronicle(text, tone = 'neutral') {
    return logChronicle(this.chronicle, this.day, text, tone);
  }

  // The merchant is the one event that asks a question instead of telling a story.
  showMerchant() {
    this.setPaused(true);
    this.audio.play('event');
    this.ui.showModal(
      `
      <div class="kicker">Day ${this.day} · A caravan</div>
      <h2>Seasoned hands</h2>
      <p class="lead">${merchantText()}</p>
      <p>They will join the line tonight, but the coin leaves your purse now.</p>
      <div class="btnrow">
        <button class="btn primary" data-action="buy">Hire archers — ${MERCHANT.cost} coin</button>
        <button class="btn" data-action="pass">Send them on</button>
      </div>
      `,
      {
        buy: () => {
          if (this.coins < MERCHANT.cost) {
            this.ui.toast('Not enough coin for the caravan.', 'danger', 2000);
            return;
          }
          this.coins -= MERCHANT.cost;
          for (let i = 0; i < MERCHANT.archers; i += 1) {
            this.spawnVillager('archer', KEEP_X + (i % 2 === 0 ? -1 : 1) * rand(28, 60), true);
          }
          this.audio.play('recruit');
          this.refreshHud(true);
          this.save();
          this.ui.toast(`${MERCHANT.archers} archers joined the line.`, 'good', 2600);
          this.resume();
        },
        pass: () => {
          this.ui.toast('The caravan moves on.', '', 1800);
          this.resume();
        },
      },
    );
  }

  refreshScout() {
    if (!this.ui) return;
    this.scoutReport = buildReport(this.wavePlan, this.scoutDetail);
    this.ui.setScout(this.scoutReport);
  }

  addToWave(type, count = 1) {
    if (!this.wavePlan) this.wavePlan = planWave(this.day);
    const entries = this.wavePlan.entries;
    let delay = entries.length ? entries[entries.length - 1].delay + 1.6 : 2;
    for (let i = 0; i < count; i += 1) {
      entries.push({ type, side: i % 2 === 0 ? 1 : -1, delay, behaviour: ENEMY_TYPES[type].behaviour });
      delay += 1.6;
    }
    const totals = {};
    let threat = 0;
    for (const entry of entries) {
      totals[entry.type] = (totals[entry.type] || 0) + 1;
      threat += ENEMY_TYPES[entry.type].threat;
    }
    this.wavePlan.totals = totals;
    this.wavePlan.threat = threat;
    this.wavePlan.count = entries.length;
    this.wavePlan.flanks = 'both';
    this.refreshScout();
  }

  spawnVagrant(side, offset = 0) {
    const v = new Vagrant(this, KEEP_X + side * (CAMP_DIST + offset) + rand(-30, 30));
    this.vagrants.push(v);
    return v;
  }

  /* ------------------------------------------------------------------ *
   * Raids, captives and saboteurs
   * ------------------------------------------------------------------ */

  // A farm is only raidable while it stands outside the frontier the walls hold.
  isOutsideWalls(building) {
    const barrier = this.getBarrier(building.side);
    if (!barrier) return true;
    return building.dist > barrier.dist;
  }

  raidTargetFor(enemy) {
    if (enemy.behaviour === 'thief') return null;
    for (const b of this.buildings) {
      if (!b.active || b.kind !== 'farm' || b.side !== enemy.side) continue;
      if (Math.abs(b.x - enemy.x) > 30) continue;
      if (!this.isOutsideWalls(b)) continue;
      return b;
    }
    return null;
  }

  onRaidBegin(enemy, farm) {
    this.toastOnce('raid', 'The Greed are burning a field outside the wall!', 'danger', 3400);
    this.audio.play('hit');
    this.sparkle(farm.x, GROUND_Y - 14, 0xffb37a, 4);
  }

  raidFarm(enemy, farm, damage) {
    if (!farm.active || !this.buildings.includes(farm)) return;
    farm.hp -= damage;
    this.sparkle(farm.x + enemy.side * 8, GROUND_Y - rand(6, 20), 0xd9b25b, 3);
    this.audio.play('wallHit');
    if (farm.hp > 0) return;

    enemy.loot += RAID.raidLoot;
    this.farmRaids += 1;
    const farmers = this.villagers.filter((v) => !v.dead && v.role === 'farmer' && v.farm === farm);
    farmers.forEach((v) => this.captureVillager(v, farm.side));
    this.destroyBuilding(farm, { raided: true });
  }

  captureVillager(villager, side) {
    const role = villager.role;
    villager.destroy();
    const x = KEEP_X + side * (CAMP_DIST - 26) + rand(-26, 26);
    this.prisoners.push(new Prisoner(this, role, x));
    this.capturedTotal += 1;
    this.recordChronicle(describeCapture(role, side), 'danger');
    this.ui.setCaptives(this.prisoners.length);
    this.audio.play('prisoner');
    this.ui.toast(
      `A ${role} was taken! Ransom them at the ${side < 0 ? 'west' : 'east'} camp before nightfall.`,
      'danger',
      5000,
    );
  }

  ransomPrisoner(prisoner) {
    if (!prisoner || prisoner.dead) return false;
    const x = prisoner.x;
    const role = prisoner.role;
    if (!prisoner.free()) return false;
    this.prisoners = this.prisoners.filter((p) => p !== prisoner);
    this.ui.setCaptives(this.prisoners.length);
    this.audio.play('ransom');
    this.spawnVillager(role, x);
    this.recordChronicle(describeRansom(role), 'good');
    this.refreshHud(true);
    return true;
  }

  onClimb(enemy, barrier) {
    this.toastOnce('climb', 'A Climber is over the wall — archers, look behind you!', 'danger', 3600);
    this.audio.play('hit');
    this.sparkle(barrier.x, GROUND_Y - (barrier.height || 42), 0xb79bff, 6);
  }

  onSapperPlant(enemy, barrier) {
    this.toastOnce('sapper', 'A Sapper is planting a charge — shoot it before it blows!', 'danger', 3800);
    this.audio.play('fuse');
    this.sparkle(barrier.x, GROUND_Y - 10, 0xff8a4a, 5);
  }

  onChargeDefused() {
    this.chargesDefused += 1;
  }

  bombBlast(enemy, barrier) {
    const damage = RAID.blastBase + RAID.blastPerDay * (this.day - 1);
    this.audio.play('blast');
    this.cameras.main.shake(280, 0.009);
    this.cameras.main.flash(140, 255, 170, 90);
    if (!barrier) return;
    this.sparkle(barrier.x + enemy.side * 10, GROUND_Y - 18, 0xffb37a, 14);
    if (!this.buildings.includes(barrier)) return;
    barrier.hp -= damage;
    if (barrier.hp <= 0) {
      this.destroyBuilding(barrier);
    } else {
      this.ui.toast(`A charge tore ${Math.round(damage)} from the ${barrier.kind}.`, 'danger', 2600);
      this.sparkle(barrier.x, GROUND_Y - barrier.height * 0.5, 0x8f96a8, 6);
    }
  }

  // Thieves reach the keep itself. The loot rides on the thief, so shooting it
  // down on the way out returns the coin.
  thiefSteal(enemy) {
    const stolen = Math.min(this.coins, RAID.raidLoot + 1);
    if (stolen > 0) {
      this.coins -= stolen;
      this.thiefStolen += stolen;
    }
    this.refreshHud(true);
    if (stolen > 0) this.recordChronicle(describeTheft(stolen), 'danger');
    this.audio.play('steal');
    this.cameras.main.shake(130, 0.002);
    this.sparkle(enemy.x, GROUND_Y - 18, 0xf4c542, 4);
    this.ui.toast(
      stolen > 0 ? `A thief slipped the line and stole ${stolen} coin!` : 'A thief found the purse empty and fled.',
      stolen > 0 ? 'danger' : '',
      3000,
    );
    return stolen;
  }

  clearRuin(site) {
    if (!site || !site.ruin) return;
    site.ruin = null;
    if (site.ruinSprite) {
      site.ruinSprite.destroy();
      site.ruinSprite = null;
    }
    this.sparkle(site.x, GROUND_Y - 8, 0xd9b25b, 6);
    this.audio.play('build');
    this.refreshSites();
  }

  toastOnce(key, text, kind = '', ttl = 3000) {
    const now = this.time.now;
    const last = this.toastKeys.get(key);
    if (last !== undefined && now - last < 6000) return;
    this.toastKeys.set(key, now);
    this.ui.toast(text, kind, ttl);
  }

  toggleSound() {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.ui.setMuted(muted);
    if (!muted) this.audio.play('coin');
  }

  /* ------------------------------------------------------------------ *
   * Economy
   * ------------------------------------------------------------------ */

  purseCap() {
    return ECON.purse[this.keep.level];
  }

  purseFull() {
    return this.coins >= this.purseCap();
  }

  // Returns whatever did not fit in the purse, so carriers can keep holding it.
  addCoins(amount) {
    if (amount <= 0) return 0;
    const room = Math.max(0, this.purseCap() - this.coins);
    const taken = Math.min(room, amount);
    if (taken > 0) {
      this.coins += taken;
      this.audio.play('coin');
      this.refreshHud(true);
    }
    return amount - taken;
  }

  depositCoins(amount, x) {
    if (this.purseFull()) return amount;
    const leftover = this.addCoins(amount);
    if (leftover < amount) this.sparkle(x, GROUND_Y - 18, 0xf4c542);
    return leftover;
  }

  spawnCoin(x) {
    if (this.groundCoins.filter((c) => !c.dead).length >= ECON.groundCoinCap) return null;
    const coin = new GroundCoin(this, clamp(x, 60, WORLD_W - 60), 1);
    this.groundCoins.push(coin);
    return coin;
  }

  findGroundCoin(x) {
    let best = null;
    let bestDist = Infinity;
    for (const coin of this.groundCoins) {
      if (coin.dead) continue;
      const d = Math.abs(coin.x - x);
      if (d < bestDist && d < 900) {
        best = coin;
        bestDist = d;
      }
    }
    return best;
  }

  updateGroundCoins() {
    if (!this.purseFull()) {
      for (const coin of this.groundCoins) {
        if (coin.dead) continue;
        if (Math.abs(coin.x - this.monarch.x) < 26) {
          this.addCoins(coin.collect());
        }
      }
    }
    this.groundCoins = this.groundCoins.filter((c) => !c.dead);
  }

  updateFarms(dt) {
    for (const b of this.buildings) {
      if (b.kind !== 'farm') continue;
      const tended = b.tended && this.isNight === false;
      b.tended = false;
      if (!tended) {
        b.timer = Math.max(b.timer, 3);
        continue;
      }
      b.timer -= dt;
      if (b.timer <= 0) {
        b.timer = ECON.farmInterval;
        this.spawnCoin(b.x + (b.side > 0 ? -18 : 18));
      }
    }
  }

  farmTend(farm) {
    if (farm) farm.tended = true;
  }

  /* ------------------------------------------------------------------ *
   * Villagers, vagrants, recruitment
   * ------------------------------------------------------------------ */

  spawnVillager(role, x, silent = false) {
    const v = new Villager(this, role, clamp(x, 80, WORLD_W - 80));
    this.villagers.push(v);
    if (role === 'farmer') this.assignFarmer(v);
    if (!silent) {
      this.sparkle(v.x, GROUND_Y - 14, 0x9fd3ff);
      this.ui.toast(`${role[0].toUpperCase()}${role.slice(1)} joined the kingdom.`, 'good', 2400);
    }
    this.refreshHud(true);
    return v;
  }

  assignFarmer(v) {
    const farms = this.buildings.filter((b) => b.kind === 'farm' && b.active);
    if (!farms.length) {
      v.farm = null;
      return;
    }
    let best = null;
    let bestDist = Infinity;
    for (const farm of farms) {
      const d = Math.abs(farm.x - v.x) + (Math.sign(farm.side) === Math.sign(v.x - KEEP_X) ? 0 : 200);
      if (d < bestDist) {
        best = farm;
        bestDist = d;
      }
    }
    v.farm = best;
  }

  deployFarmers() {
    this.villagers.forEach((v) => {
      if (v.role === 'farmer' && (!v.farm || !v.farm.active)) this.assignFarmer(v);
    });
  }

  updateVagrants(dt) {
    if (this.isNight) return;
    this.vagrantTimer -= dt;
    const alive = this.vagrants.filter((v) => !v.dead);
    if (this.vagrantTimer <= 0 && alive.length < ECON.vagrantCap) {
      this.vagrantTimer = ECON.vagrantEvery;
      const side = Math.random() < 0.5 ? -1 : 1;
      const v = new Vagrant(this, KEEP_X + side * CAMP_DIST + rand(-30, 30));
      this.vagrants.push(v);
    }
  }

  /* ------------------------------------------------------------------ *
   * Building
   * ------------------------------------------------------------------ */

  siteAt(side, index) {
    return this.sites.find((s) => s.side === side && s.index === index);
  }

  siteUnlocked(site) {
    return this.sites.every(
      (s) => s.side !== site.side || s.kind !== 'wall' || s.dist >= site.dist || (s.building && s.building.active),
    );
  }

  buildAt(site, kind, level = 1, silent = false) {
    if (!site || site.building || site.ruin) return null;
    const key = kind === 'wall' ? `wall${level}` : kind === 'tower' ? 'tower' : 'farm';
    const sprite = this.add.image(site.x, GROUND_Y + 2, key).setOrigin(0.5, 1).setDepth(-8);
    sprite.setFlipX(site.side < 0);
    const hp = kind === 'wall' ? WALL_HP[level] : kind === 'tower' ? TOWER_HP : FARM_HP;
    const height = kind === 'wall' ? 42 : kind === 'tower' ? 80 : 26;

    const building = {
      kind,
      level,
      side: site.side,
      index: site.index,
      dist: site.dist,
      x: site.x,
      sprite,
      hp,
      maxHp: hp,
      active: true,
      height,
      archers: [],
      timer: rand(6, ECON.farmInterval),
      tended: false,
    };
    site.building = building;
    this.buildings.push(building);
    sprite.setScale(0.7, 0.7);
    this.tweens.add({ targets: sprite, scaleX: 1, scaleY: 1, duration: 240, ease: 'Back.out' });
    this.sparkle(site.x, GROUND_Y - 16, 0xffe9a3);
    this.audio.play('build');
    if (!silent) this.refreshSites();
    return building;
  }

  upgradeWall(building) {
    const site = this.siteAt(building.side, building.index);
    building.level += 1;
    building.maxHp = WALL_HP[building.level];
    building.hp = building.maxHp;
    building.sprite.setTexture(`wall${building.level}`);
    building.sprite.setOrigin(0.5, 1);
    this.sparkle(building.x, GROUND_Y - 24, 0xdfe6fb);
    this.audio.play('upgrade');
    this.refreshSites();
    return site;
  }

  destroyBuilding(building, options = {}) {
    const site = this.siteAt(building.side, building.index);
    if (site) {
      site.building = null;
      // Rubble blocks the site until it is cleared, so every lost structure
      // costs coin and a trip before it can be raised again.
      site.ruin = { kind: building.kind, level: building.level, raided: Boolean(options.raided) };
      const ruin = this.add
        .image(building.x, GROUND_Y + 2, 'ruin')
        .setOrigin(0.5, 1)
        .setDepth(-7)
        .setFlipX(building.side < 0);
      ruin.setAlpha(0);
      this.tweens.add({ targets: ruin, alpha: 1, duration: 260 });
      site.ruinSprite = ruin;
    }
    this.buildings = this.buildings.filter((b) => b !== building);
    building.active = false;
    this.villagers.forEach((v) => {
      if (v.post === building) {
        v.post = null;
        v.standY = GROUND_Y;
        v.slotOffset = 0;
      }
      if (v.farm === building) v.farm = null;
    });
    for (let i = 0; i < 8; i += 1) {
      this.sparkle(building.x + rand(-16, 16), GROUND_Y - rand(4, 34), 0xd9b25b);
    }
    building.sprite.destroy();
    this.cameras.main.shake(140, 0.004);
    this.audio.play('wallDown');
    const label = building.kind === 'wall' ? 'wall' : building.kind === 'tower' ? 'tower' : 'farm';
    if (building.kind === 'farm') {
      this.ui.toast(options.raided ? 'A field was burned. Clear the rubble to rebuild.' : 'A field has fallen!', 'danger', 3400);
    } else {
      this.ui.toast(`The ${label} has fallen! Clear the rubble before rebuilding.`, 'danger', 3400);
    }
    this.recordChronicle(describeLoss(building.kind, building.side), 'danger');
    this.refreshSites();
  }

  // `bypassed` holds structures a climber is already behind, so the frontier
  // keeps moving inward as it vaults each wall.
  getBarrier(side, bypassed = null) {
    let best = null;
    for (const b of this.buildings) {
      if (b.side !== side || (b.kind !== 'wall' && b.kind !== 'tower')) continue;
      if (bypassed && bypassed.has(b)) continue;
      if (!best || b.dist > best.dist) best = b;
    }
    return best;
  }

  enemyTargetX(side, bypassed = null) {
    const barrier = this.getBarrier(side, bypassed);
    if (barrier) return barrier.x + side * 18;
    return KEEP_X + side * 82;
  }

  deployArchers() {
    this.buildings.forEach((b) => {
      b.archers = [];
    });
    this.villagers.forEach((v) => {
      if (v.role === 'archer') {
        v.post = null;
        v.slotOffset = 0;
        v.standY = GROUND_Y;
      }
    });

    for (const side of [-1, 1]) {
      const structures = this.buildings
        .filter((b) => b.side === side && (b.kind === 'wall' || b.kind === 'tower'))
        .sort((a, b) => b.dist - a.dist);
      const archers = this.villagers.filter(
        (v) => !v.dead && v.role === 'archer' && (v.x < KEEP_X ? -1 : 1) === side,
      );
      let next = 0;
      for (const structure of structures) {
        if (next >= archers.length) break;
        const cap = structure.kind === 'tower' ? towerCapacity(this.day) : wallCapacity();
        const offsets = cap >= 3 ? [-11, 0, 11] : cap === 2 ? [-9, 9] : [0];
        while (structure.archers.length < cap && next < archers.length) {
          const archer = archers[next];
          next += 1;
          archer.post = structure;
          archer.slotOffset = offsets[structure.archers.length];
          structure.archers.push(archer);
        }
      }
    }
  }

  nearestDamagedWall(x, side) {
    let best = null;
    let bestDist = 380;
    for (const b of this.buildings) {
      if (b.kind !== 'wall' || b.side !== side || b.hp >= b.maxHp) continue;
      const d = Math.abs(b.x - x);
      if (d < bestDist) {
        best = b;
        bestDist = d;
      }
    }
    return best;
  }

  repairTick(wall) {
    const now = this.time.now;
    if (now - (wall.lastFx || 0) < 220) return;
    wall.lastFx = now;
    wall.sprite.setAlpha(0.8);
    this.time.delayedCall(90, () => {
      if (wall.sprite.active) wall.sprite.setAlpha(1);
    });
  }

  /* ------------------------------------------------------------------ *
   * Combat
   * ------------------------------------------------------------------ */

  nearestEnemy(x, range) {
    let best = null;
    let bestDist = range;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.abs(e.x - x);
      if (d < bestDist) {
        best = e;
        bestDist = d;
      }
    }
    return best;
  }

  fireArrow(unit, enemy) {
    const sx = unit.sprite.x;
    const sy = (unit.standY || GROUND_Y) - 16;
    this.audio.play('arrow');
    const arrow = this.add.image(sx, sy, 'arrow').setDepth(66);
    const dist = Phaser.Math.Distance.Between(sx, sy, enemy.sprite.x, enemy.sprite.y - 12);
    arrow.setRotation(Phaser.Math.Angle.Between(sx, sy, enemy.sprite.x, enemy.sprite.y - 12));
    this.tweens.add({
      targets: arrow,
      x: enemy.sprite.x,
      y: enemy.sprite.y - 12,
      duration: clamp((dist / 640) * 1000, 110, 520),
      onComplete: () => {
        arrow.destroy();
        if (!enemy.dead) {
          enemy.takeDamage(12);
          this.sparkle(enemy.x, enemy.sprite.y - 14, 0xd94f4f, 2);
        }
      },
    });
  }

  enemyStrike(enemy) {
    const barrier = this.getBarrier(enemy.side, enemy.bypassed);
    if (!barrier) {
      this.crown = Math.max(0, this.crown - 1);
      const stolen = Math.min(this.coins, 3);
      this.coins -= stolen;
      this.cameras.main.shake(240, 0.006);
      this.cameras.main.flash(140, 150, 30, 30);
      this.audio.play('blast');
      this.ui.setCrowns(this.crown, CROWN_MAX);
      this.ui.toast('The Greed reached the keep and stole treasure!', 'danger', 3400);
      this.refreshHud(true);
      if (this.crown <= 0) this.endGame();
      return 'keep';
    }
    barrier.hp -= enemy.cfg.damage || 8;
    this.sparkle(barrier.x + enemy.side * 12, GROUND_Y - rand(10, barrier.height), 0xffb37a, 3);
    this.cameras.main.shake(60, 0.0015);
    this.audio.play('wallHit');
    if (barrier.hp <= 0) {
      this.destroyBuilding(barrier);
      return 'wallDown';
    }
    return 'wall';
  }

  onEnemyDeath(enemy) {
    this.kills += 1;
    this.advanceDecree('kill');
    const base = enemy.type === 'brute' ? 3 : 1;
    const loot = enemy.loot || 0;
    const coins = base + loot;
    for (let i = 0; i < coins; i += 1) this.spawnCoin(enemy.x + rand(-16, 16));
    this.sparkle(enemy.x, enemy.sprite.y - 12, 0x9a6bd8);
    this.cameras.main.shake(70, 0.0012);
    this.audio.play('hit');
    if (loot > 0) {
      this.toastOnce('loot', `The ${enemy.cfg.label.toLowerCase()} dropped ${loot} stolen coin.`, 'good', 2400);
    }
  }

  updateWave(dt) {
    if (!this.isNight) return;
    this.nightElapsed += dt;
    for (const entry of this.wave) {
      if (entry.spawned || entry.delay > this.nightElapsed) continue;
      entry.spawned = true;
      const e = new Enemy(this, entry.type, entry.side);
      this.enemies.push(e);
    }
  }

  cleanup() {
    this.villagers = this.villagers.filter((v) => !v.dead);
    this.prisoners = this.prisoners.filter((p) => !p.dead);
    this.vagrants = this.vagrants.filter((v) => !v.dead);
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.groundCoins = this.groundCoins.filter((c) => !c.dead);
  }

  /* ------------------------------------------------------------------ *
   * Interaction
   * ------------------------------------------------------------------ */

  updateInteraction() {
    const mx = this.monarch.x;
    let best = null;
    let bestDist = Infinity;

    const consider = (candidate, dist, max) => {
      if (dist <= max && dist < bestDist) {
        best = candidate;
        bestDist = dist;
      }
    };

    for (const site of this.sites) {
      const d = Math.abs(site.x - mx);
      if (d > 82) continue;
      if (site.building) {
        if (site.kind === 'wall' && site.building.level < maxWallLevel(this.day)) {
          consider(
            {
              type: 'upgrade',
              site,
              cost: COSTS.wallUpgrade[site.building.level + 1],
              locked: false,
              level: site.building.level + 1,
            },
            d,
            82,
          );
        }
      } else if (site.ruin) {
        consider({ type: 'ruin', site, cost: COSTS.clearRuin }, d, 82);
      } else if (this.siteUnlocked(site)) {
        consider({ type: 'build', site, cost: COSTS[site.kind], locked: false }, d, 82);
      }
    }

    if (this.keep.level < 2) {
      consider({ type: 'keep', cost: COSTS.keep[this.keep.level + 1], level: this.keep.level + 1 }, Math.abs(KEEP_X - mx), 76);
    }

    for (const vagrant of this.vagrants) {
      if (vagrant.dead) continue;
      consider(
        { type: 'recruit', vagrant, cost: COSTS.recruit[this.role], role: this.role },
        Math.abs(vagrant.x - mx),
        60,
      );
    }

    for (const prisoner of this.prisoners) {
      if (prisoner.dead) continue;
      consider(
        { type: 'ransom', prisoner, cost: RAID.ransom },
        Math.abs(prisoner.x - mx),
        58,
      );
    }

    this.interaction = best;
    this.renderPrompt(best);
  }

  renderPrompt(target) {
    if (this.ui.modalOpen) return;
    if (!target) {
      if (this.isNight) {
        this.ui.prompt('<span class="key">!</span> Hold the line until dawn');
      } else {
        const order = decreeLine(this.decrees);
        const decree = order ? ` &nbsp;·&nbsp; <b>Decree:</b> ${order}` : '';
        this.ui.prompt(`<span class="key">E</span> Build at a marked site &nbsp;·&nbsp; recruit at the camps${decree}`);
      }
      return;
    }

    const affordable = this.coins >= (target.cost || 0);

    if (target.type === 'none') {
      this.ui.prompt(`<span class="key">E</span> Wall at its highest level for this age`, true);
      return;
    }

    if (target.type === 'ruin') {
      this.ui.prompt(
        `<span class="key">E</span> Clear rubble <span class="cost">${target.cost}</span> · then rebuild here`,
        !affordable,
      );
      return;
    }

    if (target.type === 'ransom') {
      const name = `${target.prisoner.role[0].toUpperCase()}${target.prisoner.role.slice(1)}`;
      this.ui.prompt(
        `<span class="key">E</span> Ransom ${name} <span class="cost">${target.cost}</span> · the Greed return at nightfall`,
        !affordable,
      );
      return;
    }

    if (target.type === 'recruit') {
      const name = `${target.role[0].toUpperCase()}${target.role.slice(1)}`;
      this.ui.prompt(
        `<span class="key">E</span> Recruit ${name} <span class="cost">${target.cost}</span>`,
        !affordable,
      );
      return;
    }

    if (target.type === 'keep') {
      this.ui.prompt(
        `<span class="key">E</span> Upgrade keep <span class="cost">${target.cost}</span> · bigger purse, richer tribute`,
        !affordable,
      );
      return;
    }

    const { site } = target;
    if (target.type === 'build') {
      const name = BUILD_NAMES[site.kind][0];
      this.ui.prompt(`<span class="key">E</span> Build ${name} <span class="cost">${target.cost}</span>`, !affordable);
      return;
    }

    if (target.type === 'upgrade') {
      const nextLevel = site.building.level + 1;
      const name = BUILD_NAMES.wall[nextLevel - 1];
      this.ui.prompt(
        `<span class="key">E</span> Upgrade to ${name} <span class="cost">${target.cost}</span>`,
        !affordable,
      );
    }
  }

  doInteract() {
    this.updateInteraction();
    const target = this.interaction;
    if (!target || target.type === 'none') return;

    if (this.coins < target.cost) {
      this.ui.toast('Not enough coin.', 'danger', 1800);
      this.cameras.main.shake(90, 0.001);
      return;
    }

    if (target.type === 'build') {
      this.coins -= target.cost;
      this.buildAt(target.site, target.site.kind, 1);
      this.ui.toast(`${BUILD_NAMES[target.site.kind][0]} raised.`, 'good', 2000);
      this.recordChronicle(describeBuild(target.site.kind, 1, target.site.side), 'good');
      this.advanceDecree(`build:${target.site.kind}`);
    } else if (target.type === 'upgrade') {
      this.coins -= target.cost;
      this.upgradeWall(target.site.building);
      this.ui.toast(`Wall reinforced to level ${target.site.building.level}.`, 'good', 2200);
      this.recordChronicle(describeUpgrade(target.site.building.level, target.site.side), 'good');
      this.advanceDecree('upgrade');
    } else if (target.type === 'keep') {
      this.coins -= target.cost;
      this.keep.level += 1;
      this.refreshKeep();
      this.refreshSites();
      this.ui.toast(`Keep upgraded. Purse now holds ${this.purseCap()} coin.`, 'good', 3000);
      this.recordChronicle(`The keep grew a storey; the purse with it (${this.purseCap()} coin).`, 'good');
      this.advanceDecree('keep');
    } else if (target.type === 'recruit') {
      this.coins -= target.cost;
      const v = target.vagrant;
      this.vagrants = this.vagrants.filter((other) => other !== v);
      v.destroy();
      this.spawnVillager(target.role, v.x);
      this.advanceDecree(`recruit:${target.role}`);
    } else if (target.type === 'ruin') {
      this.coins -= target.cost;
      this.clearRuin(target.site);
      this.ui.toast('Rubble cleared. The site is ready to rebuild.', 'good', 2200);
      const ruin = target.site.ruin || {};
      this.recordChronicle(describeClear(ruin.kind || target.site.kind, target.site.side), 'good');
      this.advanceDecree('clear');
    } else if (target.type === 'ransom') {
      this.coins -= target.cost;
      this.ransomPrisoner(target.prisoner);
      this.advanceDecree('ransom');
    }

    this.refreshHud(true);
    this.updateInteraction();
    this.save();
  }

  refreshSites() {
    for (const site of this.sites) {
      const ghost = site.ghost;
      if (site.building) {
        ghost.container.setVisible(false);
        continue;
      }
      ghost.container.setVisible(true);
      if (site.ruin) {
        ghost.container.setAlpha(0.92);
        ghost.label.setText('Rubble — clear');
        ghost.label.setColor('#e0b07a');
        ghost.coin.setVisible(true);
        ghost.coinText.setVisible(true);
        ghost.coinText.setText(`${COSTS.clearRuin}`);
        continue;
      }
      const unlocked = this.siteUnlocked(site);
      ghost.container.setAlpha(unlocked ? 0.95 : 0.28);
      ghost.label.setText(unlocked ? BUILD_NAMES[site.kind][0] : 'Locked');
      ghost.label.setColor(unlocked ? '#c7d4f5' : '#6b7797');
      ghost.coin.setVisible(unlocked);
      ghost.coinText.setVisible(unlocked);
      ghost.coinText.setText(`${COSTS[site.kind]}`);
    }
  }

  refreshKeep() {
    const level = this.keep.level;
    this.keepSprite.setScale(1 + level * 0.02);
    this.keepBanners.forEach((b) => b.setVisible(level > 0));
    if (level > 0 && this.keepTorches.length === 0) {
      for (const side of [-1, 1]) {
        const torch = this.add.image(KEEP_X + side * 62, GROUND_Y + 2, 'torch').setOrigin(0.5, 1).setDepth(-9);
        const glow = this.add.circle(torch.x, GROUND_Y - 18, 22, 0xffb347, 0.18).setDepth(-9).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: glow, alpha: 0.32, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        this.keepTorches.push(torch, glow);
      }
    }
    if (level > 1) this.keepSprite.setTint(0xfff3d0);
  }

  /* ------------------------------------------------------------------ *
   * Effects and HUD
   * ------------------------------------------------------------------ */

  sparkle(x, y, color, count = 5) {
    for (let i = 0; i < count; i += 1) {
      const dot = this.add.circle(x, y, rand(1, 2.5), color, 1).setDepth(80);
      this.tweens.add({
        targets: dot,
        x: x + rand(-18, 18),
        y: y + rand(-22, 4),
        alpha: 0,
        duration: rand(260, 520),
        ease: 'Quad.out',
        onComplete: () => dot.destroy(),
      });
    }
  }

  refreshHud(force = false) {
    const progress = clamp(this.phaseT / (this.isNight ? NIGHT_MS / 1000 : this.dayLengthSeconds()), 0, 1);
    this.ui.setDay(this.day, this.isNight, progress);
    this.ui.setCoins(this.coins, this.purseCap());
    this.ui.setAge(AGES[ageIndexForDay(this.day)].name, AGES[ageIndexForDay(this.day)].title);
    if (force) {
      this.ui.setCrowns(this.crown, CROWN_MAX);
      this.ui.setRoles(this.role, this.roleCounts());
    } else {
      this.ui.setRoles(this.role, this.roleCounts());
    }
  }

  /* ------------------------------------------------------------------ *
   * Pause, save, endings
   * ------------------------------------------------------------------ */

  setPaused(value) {
    this.paused = value;
    if (value) {
      this.tweens.pauseAll();
      this.time.paused = true;
    } else {
      this.tweens.resumeAll();
      this.time.paused = false;
    }
  }

  togglePause() {
    if (this.over || this.introOpen) return;
    if (this.ui.modalOpen) {
      this.resume();
      return;
    }
    this.setPaused(true);
    this.save();
    this.ui.prompt('');
    this.ui.showModal(
      `
      <div class="kicker">Paused</div>
      <h2>Day ${this.day} · ${this.isNight ? 'Nightfall' : 'Daylight'}</h2>
      <p class="lead">${this.isNight ? 'The Greed are at your walls. Every archer counts.' : 'Build, recruit and expand while the light holds.'}</p>
      <div class="stats">
        <div class="stat"><div class="n">${this.coins}<span style="color:#9aa6c8;font-size:13px">/${this.purseCap()}</span></div><div class="l">Coin</div></div>
        <div class="stat"><div class="n">${this.crown}</div><div class="l">Crown</div></div>
        <div class="stat"><div class="n">${this.kills}</div><div class="l">Greed slain</div></div>
      </div>
      ${decreeMarkup(this.decrees)}
      ${chronicleMarkup(this.chronicle)}
      <div class="controls">
        <kbd>A / D</kbd><span>Walk the kingdom</span>
        <kbd>E</kbd><span>Build, upgrade, recruit</span>
        <kbd>1 2 3</kbd><span>Choose villager role</span>
        <kbd>M</kbd><span>Toggle sound</span>
        <kbd>P</kbd><span>Pause</span>
      </div>
      <div class="btnrow">
        <button class="btn primary" data-action="resume">Resume</button>
        <button class="btn" data-action="save">Save now</button>
        <button class="btn danger" data-action="restart">Abandon kingdom</button>
      </div>
      `,
      {
        resume: () => this.resume(),
        save: () => {
          this.save();
          this.ui.toast('Kingdom saved.', 'good', 1800);
        },
        restart: () => this.restart(),
      },
    );
  }

  resume() {
    this.ui.closeModal();
    this.setPaused(false);
  }

  save() {
    const counts = this.roleCounts();
    saveGame({
      version: 2,
      day: this.day,
      coins: this.coins,
      crown: this.crown,
      kills: this.kills,
      keepLevel: this.keep.level,
      won: this.won,
      villagers: counts,
      buildings: this.buildings.map((b) => ({
        side: b.side,
        index: b.index,
        kind: b.kind,
        level: b.level,
        hp: Math.round(b.hp),
      })),
      ruins: this.sites
        .filter((site) => site.ruin)
        .map((site) => ({ side: site.side, index: site.index, kind: site.ruin.kind })),
      prisoners: this.prisoners
        .filter((p) => !p.dead)
        .map((p) => ({ role: p.role, x: Math.round(p.x) })),
      chronicle: this.chronicle.entries,
      decree: serializeDecree(this.decrees),
      stats: {
        captured: this.capturedTotal,
        lost: this.captivesLost,
        stolen: this.thiefStolen,
        raids: this.farmRaids,
        defused: this.chargesDefused,
      },
    });
  }

  applySave(data) {
    this.day = Math.max(1, data.day);
    this.coins = clamp(data.coins ?? ECON.startCoins, 0, 999);
    this.crown = clamp(data.crown ?? CROWN_MAX, 1, CROWN_MAX);
    this.kills = data.kills || 0;
    this.keep.level = clamp(data.keepLevel || 0, 0, 2);
    this.won = Boolean(data.won);

    for (const saved of data.buildings || []) {
      const site = this.siteAt(saved.side, saved.index);
      if (!site || site.building) continue;
      const building = this.buildAt(site, saved.kind, clamp(saved.level, 1, 3), true);
      if (!building) continue;
      building.hp = clamp(saved.hp, 1, building.maxHp);
    }

    for (const ruin of data.ruins || []) {
      const site = this.siteAt(ruin.side, ruin.index);
      if (!site || site.building || site.ruin) continue;
      site.ruin = { kind: ruin.kind || 'wall', level: 1, raided: false };
      this.addRuinSprite(site);
    }

    const roles = ['builder', 'archer', 'farmer'];
    roles.forEach((role) => {
      const n = clamp(data.villagers?.[role] || 0, 0, 24);
      for (let i = 0; i < n; i += 1) {
        this.spawnVillager(role, KEEP_X + (i % 2 === 0 ? -1 : 1) * rand(20, 70), true);
      }
    });

    for (const caged of data.prisoners || []) {
      const x = clamp(Number(caged.x) || KEEP_X + CAMP_DIST, 80, WORLD_W - 80);
      this.prisoners.push(new Prisoner(this, caged.role || 'farmer', x));
    }

    const stats = data.stats || {};
    this.capturedTotal = clamp(stats.captured || 0, 0, 999);
    this.captivesLost = clamp(stats.lost || 0, 0, 999);
    this.thiefStolen = clamp(stats.stolen || 0, 0, 9999);
    this.farmRaids = clamp(stats.raids || 0, 0, 999);
    this.chargesDefused = clamp(stats.defused || 0, 0, 999);

    this.modifiers = { ...DEFAULT_MODIFIERS };
    this.chronicle = createChronicle(data.chronicle);
    this.decrees = restoreDecree(data.decree);
    this.wavePlan = planWave(this.day);
    this.refreshScout();
    this.ui.setCaptives(this.prisoners.length);
    this.refreshSites();
    this.refreshKeep();
    this.refreshHud(true);
    this.ui.toast(`Kingdom restored — Day ${this.day}.`, 'good', 3000);
  }

  addRuinSprite(site) {
    if (!site || !site.ruin || site.ruinSprite) return;
    site.ruinSprite = this.add
      .image(site.x, GROUND_Y + 2, 'ruin')
      .setOrigin(0.5, 1)
      .setDepth(-7)
      .setFlipX(site.side < 0);
  }

  restart() {
    clearSave();
    this.ui.closeModal();
    this.tweens.resumeAll();
    this.time.paused = false;
    this.audio.setAmbience(false);
    this.scene.restart();
  }

  endGame() {
    this.over = true;
    this.setPaused(true);
    this.audio.play('defeat');
    this.ui.prompt('');
    this.ui.showModal(
      `
      <div class="kicker">The crown is lost</div>
      <h1>The kingdom falls</h1>
      <p class="lead">The Greed carried away the last of your treasure. ${this.day > 1 ? `You held for ${this.day} days.` : 'The first night was too much.'}</p>
      <div class="stats">
        <div class="stat"><div class="n">${this.day}</div><div class="l">Days held</div></div>
        <div class="stat"><div class="n">${this.kills}</div><div class="l">Greed slain</div></div>
        <div class="stat"><div class="n">${this.buildings.length}</div><div class="l">Structures</div></div>
      </div>
      <p>Walls before fields. Archers before walls. Coin carries both.</p>
      ${this.captivesLost ? `<p>${this.captivesLost} subject${this.captivesLost > 1 ? 's were' : ' was'} carried off in the dark.</p>` : ''}
      <div class="btnrow">
        <button class="btn primary" data-action="retry">New kingdom</button>
      </div>
      `,
      { retry: () => this.restart() },
    );
  }

  showVictory() {
    this.save();
    this.setPaused(true);
    this.audio.play('victory');
    this.ui.prompt('');
    this.ui.showModal(
      `
      <div class="kicker">Fifteen nights endured</div>
      <h1>The kingdom endures</h1>
      <p class="lead">Dawn breaks over ${this.buildings.length} standing structures, and the Greed retreats beyond the treeline.</p>
      <div class="stats">
        <div class="stat"><div class="n">${this.day - 1}</div><div class="l">Nights survived</div></div>
        <div class="stat"><div class="n">${this.kills}</div><div class="l">Greed slain</div></div>
        <div class="stat"><div class="n">${this.villagers.length}</div><div class="l">Subjects</div></div>
      </div>
      <p>You can keep building to see how far the kingdom stretches.</p>
      <div class="btnrow">
        <button class="btn primary" data-action="continue">Keep playing</button>
        <button class="btn" data-action="restart">New kingdom</button>
      </div>
      `,
      {
        continue: () => this.resume(),
        restart: () => this.restart(),
      },
    );
  }

  showIntro() {
    const save = loadSave();
    const hasSave = Boolean(save);
    this.introOpen = true;
    this.setPaused(true);
    this.ui.showModal(
      `
      <div class="kicker">A side-scrolling kingdom</div>
      <h1>Sidescroller Kingdom</h1>
      <p class="lead">You are the monarch. Walk the roads, gather coin, raise walls, and hold them when the Greed comes at night.</p>
      <p>Recruit villagers at the camps beyond your walls. Farms pay for archers. Archers keep the walls standing. Walls buy another day.</p>
      <div class="controls">
        <kbd>A / D</kbd><span>Walk left and right</span>
        <kbd>E</kbd><span>Build, upgrade, recruit</span>
        <kbd>1 2 3</kbd><span>Choose the role new villagers take</span>
        <kbd>M</kbd><span>Toggle sound</span>
        <kbd>P</kbd><span>Pause and save</span>
      </div>
      <div class="btnrow">
        <button class="btn primary" data-action="new">New kingdom</button>
        ${hasSave ? `<button class="btn" data-action="continue">Continue — Day ${save.day}</button>` : ''}
      </div>
      `,
      {
        new: () => {
          clearSave();
          this.audio.unlock();
          this.introOpen = false;
          this.ui.closeModal();
          this.setPaused(false);
          this.ui.toast('Day 1 — build a palisade before dark.', 'good', 4200);
        },
        continue: () => {
          this.audio.unlock();
          this.introOpen = false;
          this.applySave(save);
          this.ui.closeModal();
          this.setPaused(false);
        },
      },
    );
  }
}
