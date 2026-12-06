// Procedural audio. No files: every sound is a short WebAudio gesture, so the
// kingdom still ships with zero binary assets.
//
// Browsers refuse to start an AudioContext before a user gesture, so `unlock`
// is called from the intro buttons and again on the first key press.

const MAX_GAIN = 0.55;

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ambience = null;
    this.muted = false;
    this.failed = false;
    this.lastPlayed = new Map();
  }

  get ready() {
    return Boolean(this.ctx) && !this.muted && !this.failed;
  }

  unlock() {
    if (this.ctx || this.failed) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) {
      this.failed = true;
      return null;
    }
    try {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = MAX_GAIN;
      this.master.connect(this.ctx.destination);
      this.startAmbience();
    } catch (err) {
      console.warn('[kingdom] audio unavailable', err);
      this.failed = true;
      this.ctx = null;
    }
    return this.ctx;
  }

  setMuted(value) {
    this.muted = Boolean(value);
    if (this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.linearRampToValueAtTime(this.muted ? 0 : MAX_GAIN, now + 0.12);
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  /* ---------------------------------------------------------------- *
   * Primitives
   * ---------------------------------------------------------------- */

  tone({ freq, to, dur = 0.16, type = 'sine', gain = 0.08, delay = 0, attack = 0.006 }) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to && to !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env);
    env.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise({ dur = 0.2, gain = 0.07, cutoff = 1200, q = 0.7, delay = 0, sweepTo }) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cutoff, t0);
    filter.Q.value = q;
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(Math.max(60, sweepTo), t0 + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  // Sounds repeat constantly (archers fire every 1.35s). A tiny throttle keeps
  // a volley from turning into a wall of noise.
  throttle(name, ms) {
    const now = performance.now();
    const last = this.lastPlayed.get(name) || 0;
    if (now - last < ms) return false;
    this.lastPlayed.set(name, now);
    return true;
  }

  /* ---------------------------------------------------------------- *
   * Ambience
   * ---------------------------------------------------------------- */

  startAmbience() {
    if (!this.ctx || this.ambience) return;
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = 0.0001;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.4;
    bus.connect(this.master);
    filter.connect(bus);

    const drone = ctx.createOscillator();
    drone.type = 'sawtooth';
    drone.frequency.value = 55;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.16;
    drone.connect(droneGain);
    droneGain.connect(filter);

    const fifth = ctx.createOscillator();
    fifth.type = 'sine';
    fifth.frequency.value = 82.5;
    const fifthGain = ctx.createGain();
    fifthGain.gain.value = 0.1;
    fifth.connect(fifthGain);
    fifthGain.connect(filter);

    // Slow breathing LFO so the drone does not sit perfectly still.
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.05;
    lfo.connect(lfoGain);
    lfoGain.connect(droneGain.gain);

    drone.start();
    fifth.start();
    lfo.start();

    bus.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 2.5);
    this.ambience = { bus, filter, drone, fifth, lfo, droneGain };
  }

  setAmbience(night) {
    if (!this.ctx || !this.ambience) return;
    const now = this.ctx.currentTime;
    const freq = night ? 210 : 460;
    this.ambience.filter.frequency.cancelScheduledValues(now);
    this.ambience.filter.frequency.linearRampToValueAtTime(freq, now + 1.6);
    this.ambience.bus.gain.cancelScheduledValues(now);
    this.ambience.bus.gain.linearRampToValueAtTime(night ? 0.62 : 0.42, now + 1.6);
  }

  /* ---------------------------------------------------------------- *
   * Named effects
   * ---------------------------------------------------------------- */

  play(name) {
    if (!this.ready) return;
    switch (name) {
      case 'coin':
        if (!this.throttle(name, 55)) return;
        this.tone({ freq: 880, to: 1320, dur: 0.09, type: 'triangle', gain: 0.05 });
        this.tone({ freq: 1320, dur: 0.07, type: 'sine', gain: 0.03, delay: 0.045 });
        break;
      case 'build':
        this.noise({ dur: 0.16, gain: 0.07, cutoff: 320 });
        this.tone({ freq: 196, to: 262, dur: 0.18, type: 'square', gain: 0.04 });
        break;
      case 'upgrade':
        this.tone({ freq: 330, to: 440, dur: 0.14, type: 'square', gain: 0.035 });
        this.tone({ freq: 440, to: 660, dur: 0.18, type: 'square', gain: 0.03, delay: 0.1 });
        break;
      case 'recruit':
        this.tone({ freq: 523, dur: 0.1, type: 'triangle', gain: 0.04 });
        this.tone({ freq: 659, dur: 0.12, type: 'triangle', gain: 0.035, delay: 0.07 });
        break;
      case 'arrow':
        if (!this.throttle(name, 70)) return;
        this.noise({ dur: 0.09, gain: 0.035, cutoff: 2600, q: 1.4, sweepTo: 900 });
        break;
      case 'hit':
        if (!this.throttle(name, 80)) return;
        this.noise({ dur: 0.07, gain: 0.05, cutoff: 900, q: 0.9 });
        break;
      case 'wallHit':
        if (!this.throttle(name, 130)) return;
        this.noise({ dur: 0.13, gain: 0.06, cutoff: 240, q: 0.6 });
        this.tone({ freq: 120, to: 80, dur: 0.12, type: 'sine', gain: 0.05 });
        break;
      case 'wallDown':
        this.noise({ dur: 0.5, gain: 0.12, cutoff: 300, sweepTo: 90, q: 0.5 });
        this.tone({ freq: 140, to: 46, dur: 0.5, type: 'sawtooth', gain: 0.06 });
        break;
      case 'blast':
        this.noise({ dur: 0.42, gain: 0.16, cutoff: 700, sweepTo: 80, q: 0.4 });
        this.tone({ freq: 90, to: 34, dur: 0.4, type: 'square', gain: 0.07 });
        break;
      case 'fuse':
        this.tone({ freq: 1500, dur: 0.06, type: 'square', gain: 0.02 });
        break;
      case 'steal':
        this.tone({ freq: 620, to: 300, dur: 0.16, type: 'sawtooth', gain: 0.045 });
        break;
      case 'ransom':
        this.tone({ freq: 392, dur: 0.12, type: 'triangle', gain: 0.05 });
        this.tone({ freq: 587, dur: 0.16, type: 'triangle', gain: 0.045, delay: 0.1 });
        break;
      case 'dawn':
        this.tone({ freq: 220, to: 330, dur: 0.5, type: 'sine', gain: 0.05 });
        this.tone({ freq: 330, to: 440, dur: 0.55, type: 'sine', gain: 0.04, delay: 0.12 });
        break;
      case 'night':
        this.tone({ freq: 110, to: 73, dur: 0.9, type: 'sawtooth', gain: 0.05 });
        this.noise({ dur: 0.9, gain: 0.05, cutoff: 200, q: 0.5 });
        break;
      case 'event':
        this.tone({ freq: 494, dur: 0.11, type: 'triangle', gain: 0.04 });
        this.tone({ freq: 740, dur: 0.14, type: 'triangle', gain: 0.035, delay: 0.1 });
        break;
      case 'victory':
        [523, 659, 784, 1046].forEach((freq, i) => {
          this.tone({ freq, dur: 0.28, type: 'triangle', gain: 0.06, delay: i * 0.14 });
        });
        break;
      case 'defeat':
        [392, 330, 262, 196].forEach((freq, i) => {
          this.tone({ freq, dur: 0.34, type: 'sawtooth', gain: 0.05, delay: i * 0.17 });
        });
        break;
      case 'prisoner':
        this.tone({ freq: 262, to: 196, dur: 0.3, type: 'triangle', gain: 0.045 });
        break;
      default:
        break;
    }
  }
}
