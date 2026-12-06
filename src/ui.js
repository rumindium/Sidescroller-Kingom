// DOM HUD and modals. The canvas handles the world; this handles the readable layer.

export class UI {
  constructor(handlers) {
    this.handlers = handlers;
    this.modalActions = {};
    this.last = {};
    this.eventTimer = null;

    this.el = {
      day: document.getElementById('hud-day'),
      phase: document.getElementById('hud-phase'),
      clock: document.getElementById('hud-clock'),
      dayPanel: document.querySelector('.panel.day'),
      coins: document.getElementById('hud-coins'),
      coinPanel: document.querySelector('.panel.coins'),
      cap: document.getElementById('hud-cap'),
      crowns: document.getElementById('hud-crowns'),
      age: document.getElementById('hud-age'),
      ageSub: document.getElementById('hud-age-sub'),
      scoutThreat: document.getElementById('hud-scout-threat'),
      scoutChips: document.getElementById('hud-scout-chips'),
      scoutPanel: document.querySelector('.panel.scout'),
      captives: document.getElementById('hud-captives'),
      captiveCount: document.getElementById('hud-captive-count'),
      event: document.getElementById('hud-event'),
      roles: document.querySelectorAll('.role'),
      roleCounts: document.querySelectorAll('button.role em'),
      prompt: document.getElementById('hud-prompt'),
      toasts: document.getElementById('hud-toasts'),
      modal: document.getElementById('modal'),
      card: document.getElementById('modal-card'),
      pause: document.getElementById('hud-pause'),
      mute: document.getElementById('hud-mute'),
    };

    this.el.pause.addEventListener('click', () => handlers.onPause());
    this.el.mute.addEventListener('click', () => handlers.onMute());
    this.el.roles.forEach((btn) => {
      btn.addEventListener('click', () => handlers.onRole(btn.dataset.role));
    });
    this.el.card.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-action]');
      if (!btn) return;
      const fn = this.modalActions[btn.dataset.action];
      if (fn) fn();
    });
  }

  setDay(day, isNight, progress) {
    if (this.last.day !== day) {
      this.el.day.textContent = day;
      this.last.day = day;
    }
    const label = isNight ? 'Nightfall' : 'Daylight';
    if (this.last.phase !== label) {
      this.el.phase.textContent = label;
      this.el.dayPanel.classList.toggle('night', isNight);
      this.last.phase = label;
    }
    this.el.clock.style.width = `${Math.round(clamp01(progress) * 100)}%`;
  }

  setCoins(coins, cap) {
    if (this.last.coins !== coins) {
      if (this.last.coins !== undefined && coins > this.last.coins) {
        this.el.coinPanel.classList.remove('pulse');
        void this.el.coinPanel.offsetWidth;
        this.el.coinPanel.classList.add('pulse');
      }
      this.el.coins.textContent = coins;
      this.last.coins = coins;
    }
    if (this.last.cap !== cap) {
      this.el.cap.textContent = cap;
      this.last.cap = cap;
    }
  }

  setCrowns(crown, max) {
    if (this.last.crown === crown) return;
    this.last.crown = crown;
    const parts = [];
    for (let i = 0; i < max; i += 1) {
      parts.push(`<span class="crown${i < crown ? '' : ' lost'}"></span>`);
    }
    this.el.crowns.innerHTML = parts.join('');
  }

  setAge(name, title) {
    if (this.last.age === name) return;
    this.el.age.textContent = name;
    this.el.ageSub.textContent = title;
    this.last.age = name;
  }

  // report comes from scout.js buildReport()
  setScout(report) {
    const key = `${report.day}|${report.count}|${report.threat}|${report.detailed}`;
    if (this.last.scout === key) return;
    this.last.scout = key;

    this.el.scoutThreat.textContent = report.label;
    this.el.scoutThreat.className = `threat ${report.tone}`;
    this.el.scoutPanel.classList.toggle('grave', report.tone === 'grave');
    this.el.scoutPanel.title = report.note;

    this.el.scoutChips.innerHTML =
      report.count === 0
        ? ''
        : report.chips
            .map((chip) => {
              const label = chip.unknown ? 'Unscouted' : chip.label;
              const cls = chip.unknown ? 'chip unknown' : `chip ${chip.type}`;
              return `<span class="${cls}" title="${label}"><i></i>${chip.count}</span>`;
            })
            .join('');

    this.el.scoutPanel.classList.toggle('unscouted', !report.detailed);
  }

  setCaptives(count) {
    if (this.last.captives === count) return;
    this.last.captives = count;
    this.el.captiveCount.textContent = count;
    this.el.captives.classList.toggle('hidden', count <= 0);
  }

  eventCard({ kicker, title, text, kind = 'neutral' }) {
    const el = this.el.event;
    if (!el) return;
    el.innerHTML = `
      <span class="kicker">${kicker}</span>
      <strong>${title}</strong>
      <span class="body">${text}</span>
    `;
    el.className = `event show ${kind}`;
    if (this.eventTimer) window.clearTimeout(this.eventTimer);
    this.eventTimer = window.setTimeout(() => {
      el.classList.remove('show');
    }, 7200);
  }

  setMuted(muted) {
    this.el.mute.classList.toggle('off', muted);
    this.el.mute.textContent = muted ? '×' : '♪';
    this.el.mute.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
  }

  setRoles(active, counts) {
    if (this.last.role !== active) {
      this.el.roles.forEach((btn) => btn.classList.toggle('active', btn.dataset.role === active));
      this.last.role = active;
    }
    this.el.roleCounts.forEach((em) => {
      const key = em.parentElement.dataset.role;
      const value = counts[key] || 0;
      if (em.textContent !== String(value)) em.textContent = value;
    });
  }

  prompt(html, warn = false) {
    if (this.last.prompt === html) return;
    this.last.prompt = html;
    this.el.prompt.innerHTML = html || '';
    this.el.prompt.classList.toggle('warn', Boolean(warn) && Boolean(html));
  }

  toast(text, kind = '', ttl = 3400) {
    const div = document.createElement('div');
    div.className = `toast ${kind}`.trim();
    div.textContent = text;
    this.el.toasts.appendChild(div);
    window.setTimeout(() => {
      div.classList.add('leaving');
      window.setTimeout(() => div.remove(), 340);
    }, ttl);
  }

  showModal(html, actions = {}) {
    this.modalActions = actions;
    this.el.card.innerHTML = html;
    this.el.modal.classList.remove('hidden');
  }

  closeModal() {
    this.modalActions = {};
    this.el.modal.classList.add('hidden');
    this.el.card.innerHTML = '';
  }

  clearTransient() {
    this.el.toasts.innerHTML = '';
    if (this.el.event) {
      this.el.event.className = 'event';
      this.el.event.innerHTML = '';
    }
    this.last = {};
  }

  get modalOpen() {
    return !this.el.modal.classList.contains('hidden');
  }
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}
