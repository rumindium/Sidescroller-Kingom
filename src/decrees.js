// Royal decrees: one standing order per day.
//
// The day already has an implied goal ("be ready before dark"), but a new
// player has no way of telling what ready means in coin and stone, and the
// only feedback is whether the wall survived. A decree names one concrete
// task, shows progress against it, and pays for it in coin, which gives the
// early days a plan and a reason to spend rather than hoard.
//
// The system deliberately simulates nothing. Every decree is measured against
// events the scene already emits (built, upgraded, recruited, slain...), so a
// decree can never disagree with what the buildings actually do, and tuning
// stays in one place.

export const DECREE_RECENT = 3;

// `kind` matches the event the scene reports. A bare kind matches every
// variant, so 'build' is satisfied by 'build:farm' as well. A qualified kind
// such as 'recruit:archer' only matches that one variant.
const DECREES = [
  {
    id: 'palisade',
    kind: 'build:wall',
    title: 'Raise the Palisade',
    text: 'A kingdom without a wall is a camp. Raise one before dark.',
    goal: 1,
    reward: 3,
    weight: 10,
    when: (ctx) => ctx.walls < 2,
  },
  {
    id: 'frontier',
    kind: 'build:wall',
    title: 'Push the Frontier',
    text: 'Two more walls, and the fields behind them sleep easier.',
    goal: 2,
    reward: 5,
    weight: 6,
    minDay: 3,
    when: (ctx) => ctx.walls >= 1 && ctx.walls < 7,
  },
  {
    id: 'levy',
    kind: 'recruit',
    title: 'Fill the Levy',
    text: 'Two more hands from the camps. Coin spent on people is never wasted.',
    goal: 2,
    reward: 3,
    weight: 9,
    when: (ctx) => ctx.villagers.total < 9,
  },
  {
    id: 'archers',
    kind: 'recruit:archer',
    title: 'Eyes on the Treeline',
    text: 'Archers are the only thing between a wall and a hole in it.',
    goal: 2,
    reward: 4,
    weight: 8,
    minDay: 2,
  },
  {
    id: 'tiller',
    kind: 'build:farm',
    title: 'Break the Soil',
    text: 'A field pays every morning. It sits outside the wall, so guard it.',
    goal: 1,
    reward: 3,
    weight: 7,
    when: (ctx) => ctx.farms < 2,
  },
  {
    id: 'granary',
    kind: 'build:farm',
    title: 'Widen the Harvest',
    text: 'Another field, another purse of tribute by dawn.',
    goal: 1,
    reward: 4,
    weight: 5,
    minDay: 5,
    when: (ctx) => ctx.farms >= 2 && ctx.farms < 5,
  },
  {
    id: 'watchtower',
    kind: 'build:tower',
    title: 'A Higher Watch',
    text: 'Height is range. Raise a watchtower on either road.',
    goal: 1,
    reward: 5,
    weight: 6,
    minDay: 2,
    when: (ctx) => ctx.towers < 2,
  },
  {
    id: 'stonemason',
    kind: 'upgrade',
    title: 'Stone and Mortar',
    text: 'Timber burns. Reinforce a wall that already stands.',
    goal: 1,
    reward: 4,
    weight: 7,
    minDay: 4,
    when: (ctx) => ctx.maxWallLevel > 1 && ctx.walls > 0,
  },
  {
    id: 'holdfast',
    kind: 'upgrade',
    title: 'Hold Fast',
    text: 'The night is longer than the wall is thick. Reinforce twice.',
    goal: 2,
    reward: 7,
    weight: 4,
    minDay: 6,
    when: (ctx) => ctx.maxWallLevel > 1 && ctx.walls >= 2,
  },
  {
    id: 'bloodprice',
    kind: 'kill',
    title: 'Blood Price',
    text: 'Every shade that reaches the wall costs more than the arrow that stops it.',
    goal: (ctx) => Math.min(4 + Math.floor(ctx.day / 2), 14),
    reward: 4,
    weight: 9,
    minDay: 2,
  },
  {
    id: 'mercy',
    kind: 'ransom',
    title: 'Ransom the Taken',
    text: 'Your subjects are held in the camps. Buy one back before nightfall.',
    goal: 1,
    reward: 3,
    weight: 14,
    when: (ctx) => ctx.prisoners > 0,
  },
  {
    id: 'rubble',
    kind: 'clear',
    title: 'Clear the Rubble',
    text: 'Rubble is a site doing nothing. Clear it and raise something.',
    goal: 1,
    reward: 3,
    weight: 14,
    when: (ctx) => ctx.ruins > 0,
  },
  {
    id: 'treasury',
    kind: 'keep',
    title: 'Deepen the Purse',
    text: 'A larger keep holds a larger purse, and the tribute grows with it.',
    goal: 1,
    reward: 6,
    weight: 5,
    minDay: 3,
    when: (ctx) => ctx.keepLevel < 2,
  },
  {
    id: 'muster',
    kind: 'recruit',
    title: 'Sound the Muster',
    text: 'Three more subjects on the roads. Bodies, not banners.',
    goal: 3,
    reward: 6,
    weight: 5,
    minDay: 5,
    when: (ctx) => ctx.villagers.total >= 4,
  },
];

export function createDecreeState() {
  return { day: 1, active: null, done: 0, missed: 0, recent: [] };
}

export function decreeById(id) {
  return DECREES.find((decree) => decree.id === id) || null;
}

export function decreeDeck() {
  return DECREES.map((decree) => ({ id: decree.id, kind: decree.kind, title: decree.title, minDay: decree.minDay || 1 }));
}

function clampInt(value, min, max) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function kindMatches(decreeKind, eventKind) {
  if (decreeKind === eventKind) return true;
  return typeof eventKind === 'string' && eventKind.startsWith(`${decreeKind}:`);
}

// A decree is only offered when its own condition holds: there is no point
// ordering a watchtower when both roads already carry one.
function eligible(decree, ctx) {
  if (decree.minDay && ctx.day < decree.minDay) return false;
  if (typeof decree.when === 'function' && !decree.when(ctx)) return false;
  return true;
}

function goalFor(decree, ctx) {
  const raw = typeof decree.goal === 'function' ? decree.goal(ctx) : decree.goal;
  return Math.max(1, Math.round(Number(raw) || 1));
}

function weightedPick(pool, rng) {
  const total = pool.reduce((sum, decree) => sum + decree.weight, 0);
  let roll = rng() * total;
  for (const decree of pool) {
    roll -= decree.weight;
    if (roll <= 0) return decree;
  }
  return pool[pool.length - 1];
}

// Called at dawn. Any decree still standing when the next one is issued simply
// lapses, which is why the pause screen counts them.
export function issueDecree(state, ctx, rng = Math.random) {
  if (!state || !ctx) return null;

  if (state.active) {
    state.missed += 1;
    state.recent = [state.active.id, ...state.recent].slice(0, DECREE_RECENT);
    state.active = null;
  }
  state.day = clampInt(ctx.day, 1, 999);

  // Prefer orders that have not been handed out recently, but never end up
  // empty-handed: if the fresh pool is empty, the recent ones are fair game.
  let pool = DECREES.filter((decree) => eligible(decree, ctx) && !state.recent.includes(decree.id));
  if (!pool.length) pool = DECREES.filter((decree) => eligible(decree, ctx));
  if (!pool.length) return null;

  const picked = weightedPick(pool, rng);
  state.active = {
    id: picked.id,
    kind: picked.kind,
    title: picked.title,
    text: picked.text,
    reward: picked.reward,
    goal: goalFor(picked, ctx),
    progress: 0,
    day: ctx.day,
  };
  return state.active;
}

// Reports one game event against the standing decree. Returns whether this
// call completed it, so the scene knows to pay out.
export function recordDecree(state, eventKind, amount = 1) {
  const active = state && state.active;
  const step = Number(amount) || 0;
  if (!active || step <= 0) {
    return { progress: active ? active.progress : 0, goal: active ? active.goal : 0, completed: false, decree: null };
  }
  if (!kindMatches(active.kind, eventKind)) {
    return { progress: active.progress, goal: active.goal, completed: false, decree: null };
  }

  active.progress = Math.min(active.goal, active.progress + step);
  if (active.progress < active.goal) {
    return { progress: active.progress, goal: active.goal, completed: false, decree: null };
  }

  state.done += 1;
  state.recent = [active.id, ...state.recent].slice(0, DECREE_RECENT);
  const decree = active;
  state.active = null;
  return { progress: decree.goal, goal: decree.goal, completed: true, decree };
}

export function decreeLine(state) {
  const active = state && state.active;
  if (!active) return '';
  return `${active.title} ${active.progress}/${active.goal}`;
}

export function decreeProgress(state) {
  const active = state && state.active;
  if (!active || !active.goal) return 0;
  return Math.max(0, Math.min(1, active.progress / active.goal));
}

export function decreeMarkup(state) {
  if (!state) return '';
  const active = state.active;
  if (!active) {
    const tail = state.missed ? `, ${state.missed} allowed to lapse` : '';
    return `<div class="kicker">Royal decree</div>
      <p class="lead">No standing order. ${state.done} fulfilled${tail}.</p>`;
  }
  const percent = Math.round(decreeProgress(state) * 100);
  return `<div class="kicker">Royal decree · Day ${active.day}</div>
      <h2>${active.title}</h2>
      <p class="lead">${active.text}</p>
      <div class="stats">
        <div class="stat"><div class="n">${active.progress}/${active.goal}</div><div class="l">Progress</div></div>
        <div class="stat"><div class="n">+${active.reward}</div><div class="l">Coin reward</div></div>
        <div class="stat"><div class="n">${percent}%</div><div class="l">Standing</div></div>
      </div>`;
}

export function serializeDecree(state) {
  if (!state) return null;
  const active = state.active;
  return {
    day: clampInt(state.day, 1, 999),
    done: clampInt(state.done, 0, 999),
    missed: clampInt(state.missed, 0, 999),
    recent: Array.isArray(state.recent) ? state.recent.filter((id) => typeof id === 'string' && decreeById(id)).slice(0, DECREE_RECENT) : [],
    active:
      active && decreeById(active.id)
        ? {
            id: active.id,
            goal: clampInt(active.goal, 1, 99),
            progress: clampInt(active.progress, 0, 99),
            day: clampInt(active.day, 1, 999),
          }
        : null,
  };
}

// Saves are player-writable, so a restored decree is rebuilt from the
// definition list rather than trusted: only the id, progress and counters are
// carried across, and every string in the card comes from this file.
export function restoreDecree(raw) {
  const state = createDecreeState();
  if (!raw || typeof raw !== 'object') return state;

  state.day = clampInt(raw.day, 1, 999);
  state.done = clampInt(raw.done, 0, 999);
  state.missed = clampInt(raw.missed, 0, 999);
  state.recent = Array.isArray(raw.recent)
    ? raw.recent.filter((id) => typeof id === 'string' && decreeById(id)).slice(0, DECREE_RECENT)
    : [];

  const saved = raw.active;
  const base = saved && typeof saved === 'object' ? decreeById(saved.id) : null;
  if (base) {
    const goal = clampInt(saved.goal, 1, 99);
    const progress = clampInt(saved.progress, 0, goal);
    if (progress < goal) {
      state.active = {
        id: base.id,
        kind: base.kind,
        title: base.title,
        text: base.text,
        reward: base.reward,
        goal,
        progress,
        day: clampInt(saved.day, 1, 999),
      };
    }
  }
  return state;
}
