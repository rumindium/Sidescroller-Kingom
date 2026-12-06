import Phaser from 'phaser';
import { ENEMY_TYPES, GROUND_Y, KEEP_X, PORTAL_DIST, RAID } from './config.js';

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = Phaser.Math.Clamp;

export class Unit {
  constructor(scene, x, texture, depth = 60) {
    this.scene = scene;
    this.x = x;
    this.dead = false;
    this.speed = 60;
    this.t = Math.random() * 10;
    this.moving = false;
    this.sprite = scene.add.sprite(x, GROUND_Y, texture).setOrigin(0.5, 1).setDepth(depth);
  }

  moveToward(tx, speed, dt) {
    const dx = tx - this.x;
    if (Math.abs(dx) < 2.5) {
      this.moving = false;
      return true;
    }
    const dir = Math.sign(dx);
    this.x += dir * Math.min(speed * dt, Math.abs(dx));
    this.sprite.setFlipX(dir < 0);
    this.moving = true;
    return false;
  }

  bob(dt, amplitude = 1.4, baseY = GROUND_Y) {
    this.t += dt;
    if (this.moving) {
      this.sprite.y = baseY - Math.abs(Math.sin(this.t * 9)) * amplitude;
    } else {
      this.sprite.y = baseY - (Math.sin(this.t * 2) * 0.5 + 0.5) * 0.6;
    }
  }

  syncSprite() {
    this.sprite.x = this.x;
  }

  destroy() {
    if (this.dead) return;
    this.dead = true;
    this.sprite.destroy();
  }
}

export class Villager extends Unit {
  constructor(scene, role, x) {
    const key = role === 'builder' ? 'builder' : role === 'archer' ? 'archer' : 'farmer';
    super(scene, x, key);
    this.role = role;
    this.speed = role === 'archer' ? 78 : role === 'farmer' ? 54 : 66;
    this.carry = 0;
    this.state = 'idle';
    this.post = null;
    this.farm = null;
    this.cooldown = rand(0, 0.6);
    this.wanderX = x;
    this.wanderTimer = 0;
    this.homeSide = x < KEEP_X ? -1 : 1;
    this.standY = GROUND_Y;
    this.slotOffset = 0;
    this.spooked = false;
  }

  update(dt) {
    if (this.dead) return;
    if (this.scene.isNight) {
      this.updateNight(dt);
    } else {
      // Sickness and long nights slow the kingdom's hands, not its feet at war.
      const pace = this.scene.workSpeed ? this.scene.workSpeed() : 1;
      this.updateDay(dt * pace);
    }
    this.syncSprite();
    this.bob(dt, 1.4, this.standY);
  }

  updateNight(dt) {
    if (this.role === 'archer') {
      this.updateArcher(dt, true);
      return;
    }
    this.standY = GROUND_Y;
    // Everybody else shelters behind the keep.
    const target = KEEP_X + this.homeSide * rand(26, 62);
    if (this.moveToward(target, this.speed, dt)) {
      this.moving = false;
    }
    if (this.role === 'builder') this.tryRepair(dt);
  }

  updateDay(dt) {
    if (this.role === 'builder') return this.updateBuilder(dt);
    if (this.role === 'archer') return this.updateArcher(dt, false);
    return this.updateFarmer(dt);
  }

  updateBuilder(dt) {
    if (this.carry > 0) {
      const home = KEEP_X + this.homeSide * rand(18, 44);
      if (this.moveToward(home, this.speed, dt)) {
        this.carry = this.scene.depositCoins(this.carry, this.x);
      }
      return;
    }

    // A full purse means standing guard rather than fetching coin.
    if (!this.scene.purseFull()) {
      const coin = this.scene.findGroundCoin(this.x);
      if (coin) {
        if (this.moveToward(coin.x, this.speed, dt)) {
          this.carry += coin.collect();
        }
        return;
      }
    }

    if (this.tryRepair(dt)) return;

    this.wander(dt, KEEP_X + this.homeSide * 40, 90);
  }

  tryRepair(dt) {
    const wall = this.scene.nearestDamagedWall(this.x, this.homeSide);
    if (!wall) return false;
    if (this.moveToward(wall.x + this.homeSide * -14, this.speed, dt)) {
      wall.hp = Math.min(wall.maxHp, wall.hp + 9 * dt);
      this.scene.repairTick(wall);
    }
    return true;
  }

  updateArcher(dt, atNight) {
    let targetX;
    let targetY = GROUND_Y;
    if (atNight && this.post && this.post.active) {
      targetX = this.post.x + (this.slotOffset || 0);
      targetY = GROUND_Y - this.post.height + 2;
    } else {
      targetX = KEEP_X + this.homeSide * (atNight ? 54 : rand(24, 70));
      if (atNight) targetY = GROUND_Y - 96;
    }

    const arrived = this.moveToward(targetX, this.speed, dt);
    this.standY = arrived ? targetY : GROUND_Y;

    if (atNight) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) {
        const range = this.post && this.post.kind === 'tower' ? 300 : 250;
        const enemy = this.scene.nearestEnemy(this.x, range);
        if (enemy) {
          this.cooldown = 1.35;
          this.sprite.setFlipX(enemy.x < this.x);
          this.scene.fireArrow(this, enemy);
        } else {
          this.cooldown = 0.35;
        }
      }
    } else {
      this.post = null;
    }
  }

  updateFarmer(dt) {
    const farm = this.farm && this.farm.active ? this.farm : null;
    if (!farm) {
      this.wander(dt, KEEP_X + this.homeSide * 80, 60);
      return;
    }
    if (this.moveToward(farm.x - 6, this.speed, dt)) {
      this.scene.farmTend(farm, dt);
    }
  }

  wander(dt, center, radius) {
    this.wanderTimer -= dt;
    if (this.wanderTimer <= 0) {
      this.wanderTimer = rand(2.4, 5);
      this.wanderX = center + rand(-radius, radius);
    }
    this.moveToward(this.wanderX, this.speed * 0.6, dt);
  }
}

export class Vagrant extends Unit {
  constructor(scene, x) {
    super(scene, x, 'vagrant');
    this.speed = 22;
    this.wanderX = x;
    this.timer = rand(0, 3);
    this.baseX = x;
  }

  update(dt) {
    if (this.dead) return;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = rand(2, 4.5);
      this.wanderX = clamp(this.baseX + rand(-46, 46), 40, this.scene.worldW - 40);
    }
    this.moveToward(this.wanderX, this.speed, dt);
    this.syncSprite();
    this.bob(dt, 0.8);
  }
}

// A villager taken by the Greed. Caged at one of the camps until ransomed;
// at nightfall the cage is emptied and the villager is gone for good.
export class Prisoner {
  constructor(scene, role, x) {
    this.scene = scene;
    this.role = role;
    this.x = x;
    this.dead = false;
    this.freed = false;
    this.t = rand(0, 6);
    this.sprite = scene.add
      .sprite(x, GROUND_Y, 'prisoner')
      .setOrigin(0.5, 1)
      .setDepth(54)
      .setAlpha(0.9);
    this.cage = scene.add.image(x, GROUND_Y + 2, 'cage').setOrigin(0.5, 1).setDepth(55);
    this.marker = scene.add
      .text(x, GROUND_Y - 34, '!', {
        fontFamily: 'Inter, Segoe UI, system-ui, sans-serif',
        fontSize: '13px',
        color: '#ffb4b4',
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setDepth(56);
    scene.tweens.add({
      targets: this.marker,
      y: GROUND_Y - 40,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
  }

  update(dt) {
    if (this.dead) return;
    this.t += dt;
    this.sprite.y = GROUND_Y - Math.abs(Math.sin(this.t * 1.6)) * 1.1;
  }

  free() {
    if (this.dead) return false;
    this.freed = true;
    this.destroy();
    return true;
  }

  destroy() {
    if (this.dead) return;
    this.dead = true;
    this.scene.tweens.killTweensOf(this.marker);
    this.sprite.destroy();
    this.cage.destroy();
    this.marker.destroy();
  }
}

// A sapper's charge. It ticks down on its own, so killing the sapper is the
// only way to stop it, and killing it is rewarded with a defuse.
export class Bomb {
  constructor(scene, owner, barrier) {
    this.scene = scene;
    this.owner = owner;
    this.barrier = barrier;
    this.side = owner.side;
    this.fuse = RAID.fuse;
    this.exploded = false;
    this.defused = false;
    this.dead = false;
    this.x = barrier.x + this.side * 16;
    this.sprite = scene.add.image(this.x, GROUND_Y + 2, 'bomb').setOrigin(0.5, 1).setDepth(59);
    this.glow = scene.add
      .circle(this.x, GROUND_Y - 11, 9, 0xff8a4a, 0.35)
      .setDepth(58)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.blink = 0;
    this.tween = scene.tweens.add({
      targets: this.glow,
      alpha: 0.12,
      scale: 0.7,
      duration: 260,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
  }

  update(dt) {
    if (this.dead) return;
    this.fuse -= dt;
    this.blink += dt;
    if (this.fuse <= 1.2) {
      // Faster, brighter pulse as the fuse burns down.
      const beat = 0.18 + (this.fuse / 1.2) * 0.2;
      if (this.blink >= beat) {
        this.blink = 0;
        this.scene.audio?.play('fuse');
        this.glow.setAlpha(0.75);
        this.scene.tweens.add({ targets: this.glow, alpha: 0.32, duration: 120 });
      }
    }
    if (this.fuse <= 0) this.boom();
  }

  boom() {
    if (this.dead) return;
    this.exploded = true;
    this.cleanup();
    this.scene.bombBlast(this.owner, this.barrier);
  }

  defuse() {
    if (this.dead || this.exploded) return;
    this.defused = true;
    this.cleanup();
    this.scene.onChargeDefused();
    this.scene.sparkle(this.x, GROUND_Y - 14, 0x9fd3ff, 6);
    this.scene.toastOnce('charge', 'The charge was cut down before it blew.', 'good');
  }

  cleanup() {
    this.dead = true;
    if (this.tween) this.tween.stop();
    this.sprite.destroy();
    this.glow.destroy();
  }
}

export class Enemy {
  constructor(scene, type, side) {
    this.scene = scene;
    this.type = type;
    this.cfg = ENEMY_TYPES[type];
    this.behaviour = this.cfg.behaviour || 'siege';
    this.side = side;
    this.maxHp = Math.round(this.cfg.hp + this.cfg.hpPerDay * (scene.day - 1));
    this.hp = this.maxHp;
    this.dead = false;
    this.state = 'walk';
    this.bypassed = new Set();
    this.bomb = null;
    this.climb = null;
    this.raidTarget = null;
    this.loot = 0;
    this.x = KEEP_X + side * (PORTAL_DIST + 26);
    this.speed = this.cfg.speed * rand(0.92, 1.1);
    this.cooldown = rand(0.4, 1.2);
    this.t = Math.random() * 10;
    this.lungeOffset = 0;
    this.baseY = GROUND_Y + rand(-3, 3);
    this.sprite = scene.add
      .sprite(this.x, this.baseY, type)
      .setOrigin(0.5, 1)
      .setDepth(58)
      .setAlpha(0);
    this.sprite.setFlipX(side > 0);
    scene.tweens.add({ targets: this.sprite, alpha: 1, duration: 450 });

    this.barBg = scene.add.rectangle(this.x, this.baseY - this.sprite.height - 8, 22, 3, 0x000000, 0.55).setDepth(70).setVisible(false);
    this.barFill = scene.add.rectangle(this.x - 10, this.baseY - this.sprite.height - 8, 20, 2, 0xe05a5a, 1).setOrigin(0, 0.5).setDepth(71).setVisible(false);
  }

  get alive() {
    return !this.dead && this.state !== 'flee';
  }

  update(dt) {
    if (this.dead) return;

    switch (this.state) {
      case 'flee':
        this.updateFlee(dt);
        break;
      case 'walk':
        this.updateWalk(dt);
        break;
      case 'attack':
        this.updateAttack(dt);
        break;
      case 'climb':
        this.updateClimb(dt);
        return;
      case 'plant':
        this.updatePlant(dt);
        break;
      case 'raid':
        this.updateRaid(dt);
        break;
      case 'steal':
        this.updateSteal(dt);
        break;
      default:
        break;
    }
    if (this.dead) return;

    this.t += dt;
    this.movingBob = this.state === 'walk' || this.state === 'raid';
    this.sprite.x = this.x + (this.lungeOffset || 0);
    this.sprite.y = this.baseY - (this.movingBob ? Math.abs(Math.sin(this.t * 10)) * 1.5 : 0);
    if (this.barBg.visible) this.updateBar();
  }

  updateFlee(dt) {
    this.x += this.side * this.speed * 1.5 * dt;
    this.sprite.setFlipX(this.side < 0);
    if (this.x > KEEP_X + PORTAL_DIST + 60 || this.x < KEEP_X - PORTAL_DIST - 60) {
      this.destroy();
    }
  }

  updateWalk(dt) {
    // A thief ignores the line entirely and goes for the purse.
    const target =
      this.behaviour === 'thief'
        ? KEEP_X + this.side * 54
        : this.scene.enemyTargetX(this.side, this.bypassed);
    const dx = target - this.x;

    if (Math.abs(dx) < 6 || Math.sign(dx) !== -this.side) {
      this.beginAssault();
      return;
    }

    // Anything undefended on the way is fair game.
    if (this.tryRaid()) return;
    if (this.behaviour === 'thief') this.scoopLoot();

    this.x += Math.sign(dx) * this.speed * dt;
    this.sprite.setFlipX(dx < 0);
  }

  beginAssault() {
    if (this.behaviour === 'climber') {
      const barrier = this.scene.getBarrier(this.side, this.bypassed);
      if (barrier) {
        this.startClimb(barrier);
        return;
      }
    }
    if (this.behaviour === 'sapper') {
      const barrier = this.scene.getBarrier(this.side, this.bypassed);
      if (barrier) {
        this.startPlant(barrier);
        return;
      }
    }
    if (this.behaviour === 'thief') {
      this.state = 'steal';
      this.cooldown = 0.35;
      this.sprite.setFlipX(this.side > 0);
      return;
    }
    this.state = 'attack';
  }

  updateAttack(dt) {
    this.cooldown -= dt;
    if (this.cooldown > 0) return;
    const result = this.scene.enemyStrike(this);
    this.cooldown = this.type === 'brute' ? 1.5 : 1.05;
    this.lunge();
    if (result === 'keep') {
      this.state = 'flee';
    } else if (result === 'wallDown') {
      this.state = 'walk';
    }
  }

  /* ---------------------------------------------------------------- *
   * Climber
   * ---------------------------------------------------------------- */

  startClimb(barrier) {
    this.state = 'climb';
    this.climb = {
      t: 0,
      dur: RAID.climbTime,
      fromX: this.x,
      toX: barrier.x - this.side * 26,
      height: barrier.height || 42,
      barrier,
    };
    // It is over the wall the moment it lands; the wall survives untouched.
    this.bypassed.add(barrier);
    this.scene.onClimb(this, barrier);
  }

  updateClimb(dt) {
    const c = this.climb;
    if (!c) {
      this.state = 'walk';
      return;
    }
    c.t += dt;
    const p = clamp(c.t / c.dur, 0, 1);
    const ease = p * p * (3 - 2 * p);
    this.x = Phaser.Math.Linear(c.fromX, c.toX, ease);
    const arc = Math.sin(p * Math.PI);
    this.sprite.x = this.x;
    this.sprite.y = this.baseY - arc * (c.height + 18);
    this.sprite.setFlipX(this.side > 0);
    if (p >= 1) {
      this.climb = null;
      this.state = 'walk';
      this.sprite.y = this.baseY;
      this.scene.sparkle(this.x, GROUND_Y - 6, 0x9a6bd8, 3);
    }
  }

  /* ---------------------------------------------------------------- *
   * Sapper
   * ---------------------------------------------------------------- */

  startPlant(barrier) {
    this.state = 'plant';
    this.bomb = new Bomb(this.scene, this, barrier);
    this.cooldown = RAID.fuse;
    this.scene.onSapperPlant(this, barrier);
  }

  updatePlant(dt) {
    this.cooldown -= dt;
    if (this.bomb) {
      this.bomb.update(dt);
      if (this.bomb.exploded) {
        this.bomb = null;
        this.destroy();
        return;
      }
    }
    if (this.cooldown <= 0 && !this.bomb) {
      this.state = 'walk';
    }
  }

  /* ---------------------------------------------------------------- *
   * Thief
   * ---------------------------------------------------------------- */

  // Loose coin on the road is picked up on the way through.
  scoopLoot() {
    if (this.loot >= 4) return;
    const coin = this.scene.findGroundCoin(this.x, 22);
    if (coin) {
      this.loot += coin.collect();
      this.scene.audio?.play('steal');
    }
  }

  updateSteal(dt) {
    this.cooldown -= dt;
    if (this.cooldown > 0) return;
    const taken = this.scene.thiefSteal(this);
    this.loot += taken;
    this.state = 'flee';
    this.sprite.setFlipX(this.side < 0);
  }

  /* ---------------------------------------------------------------- *
   * Raider
   * ---------------------------------------------------------------- */

  tryRaid() {
    if (this.behaviour === 'thief') return false;
    const farm = this.scene.raidTargetFor(this);
    if (!farm) return false;
    this.state = 'raid';
    this.raidTarget = farm;
    this.cooldown = 0.4;
    this.scene.onRaidBegin(this, farm);
    return true;
  }

  updateRaid(dt) {
    const farm = this.raidTarget;
    if (!farm || !farm.active) {
      this.raidTarget = null;
      this.state = 'walk';
      return;
    }
    this.cooldown -= dt;
    if (this.cooldown > 0) return;
    this.cooldown = 1.1;
    this.lunge();
    this.scene.raidFarm(this, farm, RAID.raidDamage);
    if (!farm.active) {
      this.raidTarget = null;
      this.state = 'walk';
    }
  }

  /* ---------------------------------------------------------------- *
   * Shared
   * ---------------------------------------------------------------- */

  lunge() {
    const dir = this.side > 0 ? -1 : 1;
    this.scene.tweens.add({
      targets: this,
      lungeOffset: dir * 9,
      duration: 90,
      yoyo: true,
    });
  }

  updateBar() {
    const y = this.baseY - this.sprite.height - 9;
    this.barBg.setPosition(this.x, y);
    this.barFill.setPosition(this.x - 10, y);
    this.barFill.width = 20 * clamp(this.hp / this.maxHp, 0, 1);
  }

  takeDamage(amount) {
    if (this.dead || this.state === 'flee') return;
    this.hp -= amount;
    this.barBg.setVisible(true);
    this.barFill.setVisible(true);
    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => {
      if (this.sprite.active) this.sprite.clearTint();
    });
    this.updateBar();
    if (this.hp <= 0) {
      this.scene.onEnemyDeath(this);
      this.destroy();
    }
  }

  destroy() {
    if (this.dead) return;
    this.dead = true;
    this.state = 'flee';
    this.barBg.destroy();
    this.barFill.destroy();
    this.sprite.destroy();
    if (this.bomb) {
      this.bomb.defuse();
      this.bomb = null;
    }
  }
}

export class GroundCoin {
  constructor(scene, x, amount = 1) {
    this.scene = scene;
    this.x = x;
    this.amount = amount;
    this.dead = false;
    this.sprite = scene.add.sprite(x, GROUND_Y - 7, 'coin').setDepth(55);
    this.t = Math.random() * 10;
    scene.tweens.add({
      targets: this.sprite,
      y: GROUND_Y - 13,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
      delay: rand(0, 400),
    });
    this.sprite.setScale(0);
    scene.tweens.add({ targets: this.sprite, scale: 1, duration: 260, ease: 'Back.out' });
  }

  collect() {
    if (this.dead) return 0;
    this.dead = true;
    this.scene.sparkle(this.sprite.x, this.sprite.y, 0xf4c542);
    this.scene.tweens.killTweensOf(this.sprite);
    this.sprite.destroy();
    return this.amount;
  }
}
