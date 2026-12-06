// The chronicle is the run's own memory.
//
// A kingdom game is mostly a long string of small events: a wall raised, a
// villager taken, a thief lifting coin. On their own they vanish with the
// toast that announced them, so the pause screen had no way of telling the
// player what kind of run they were having. This module keeps a bounded,
// plain-text log of those moments and renders it, grouped by day, next to the
// pause stats.
//
// Two rules keep it honest:
//   * It only stores prose and a day number, never object references, so it
//     can be serialised into the save and restored without dragging the whole
//     scene graph with it.
//   * Entries are capped twice (count and length) because the save is
//     player-writable and a malformed save must not be able to bloat or
//     corrupt the HUD.

export const CHRONICLE_LIMIT = 80;
const TEXT_LIMIT = 200;
const TONES = new Set(['good', 'danger', 'neutral']);

const SIDE_NAME = { '-1': 'west', 1: 'east' };
const sideName = (side) => SIDE_NAME[side] || SIDE_NAME[side < 0 ? -1 : 1];

function clampInt(value, min, max) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Accepts anything that came out of localStorage and returns entries the HUD
// can render without a second thought.
export function sanitizeEntries(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    if (typeof entry.text !== 'string' || !entry.text.trim()) continue;
    const day = clampInt(entry.day, 1, 999);
    const text = entry.text.trim().slice(0, TEXT_LIMIT);
    const tone = TONES.has(entry.tone) ? entry.tone : 'neutral';
    out.push({ day, text, tone });
    if (out.length >= CHRONICLE_LIMIT) break;
  }
  return out;
}

export function createChronicle(entries = []) {
  return { entries: sanitizeEntries(entries) };
}

// Appends an entry and drops the oldest ones once the log is full. Returns the
// stored entry so callers can react to it if they ever need to.
export function logChronicle(chronicle, day, text, tone = 'neutral') {
  if (!chronicle || !Array.isArray(chronicle.entries)) return null;
  if (typeof text !== 'string') return null;
  const clean = text.trim().slice(0, TEXT_LIMIT);
  if (!clean) return null;
  const entry = {
    day: clampInt(day, 1, 999),
    text: clean,
    tone: TONES.has(tone) ? tone : 'neutral',
  };
  chronicle.entries.push(entry);
  const overflow = chronicle.entries.length - CHRONICLE_LIMIT;
  if (overflow > 0) chronicle.entries.splice(0, overflow);
  return entry;
}

// Newest first: the pause screen is read top down, and the most recent thing
// that happened is the one the player wants to confirm.
export function recentEntries(chronicle, count = 9) {
  if (!chronicle || !Array.isArray(chronicle.entries)) return [];
  return chronicle.entries.slice(-Math.max(1, count)).reverse();
}

export function entriesForDay(chronicle, day) {
  if (!chronicle || !Array.isArray(chronicle.entries)) return [];
  return chronicle.entries.filter((entry) => entry.day === day);
}

export function tally(chronicle) {
  const counts = { good: 0, danger: 0, neutral: 0 };
  if (!chronicle || !Array.isArray(chronicle.entries)) return counts;
  for (const entry of chronicle.entries) {
    counts[entry.tone] = (counts[entry.tone] || 0) + 1;
  }
  return counts;
}

// A single muted line for the HUD prompt, useful before the pause screen is
// open: "Day 3 · the east wall fell".
export function chronicleLine(chronicle) {
  const [latest] = recentEntries(chronicle, 1);
  if (!latest) return '';
  return `Day ${latest.day} · ${latest.text}`;
}

export function chronicleMarkup(chronicle, options = {}) {
  const limit = clampInt(options.limit ?? 9, 1, 24);
  const empty = options.empty || 'Nothing worth writing down yet.';
  const entries = recentEntries(chronicle, limit);
  if (!entries.length) {
    return `<div class="kicker">Chronicle</div>\n      <p class="lead">${escapeHtml(empty)}</p>`;
  }
  const rows = entries
    .map((entry) => {
      const tone = entry.tone === 'danger' ? ' data-tone="danger"' : entry.tone === 'good' ? ' data-tone="good"' : '';
      return `<kbd>D${entry.day}</kbd><span${tone}>${escapeHtml(entry.text)}</span>`;
    })
    .join('');
  return `<div class="kicker">Chronicle</div>\n      <div class="controls">${rows}</div>`;
}

/* -------------------------------------------------------------------------- *
 * Prose helpers
 *
 * The wording of every logged moment lives here rather than in the scene, so
 * the log reads like a record instead of a stack of debug strings and the
 * scene stays about state changes.
 * -------------------------------------------------------------------------- */

export function describeBuild(kind, level = 1, side = 1) {
  const where = sideName(side);
  if (kind === 'wall') {
    const name = level >= 3 ? 'a fortified wall' : level === 2 ? 'a stone wall' : 'a palisade';
    return `Raised ${name} on the ${where} road.`;
  }
  if (kind === 'tower') return `A watchtower went up on the ${where} road.`;
  if (kind === 'farm') return `New soil broken on the ${where} side.`;
  return `Something was built on the ${where} side.`;
}

export function describeUpgrade(level, side) {
  return `Reinforced the ${sideName(side)} wall to level ${level}.`;
}

export function describeLoss(kind, side) {
  const label = kind === 'tower' ? 'watchtower' : kind === 'farm' ? 'field' : 'wall';
  return `The ${label} on the ${sideName(side)} side fell; only rubble remains.`;
}

export function describeClear(kind, side) {
  const label = kind === 'tower' ? 'watchtower' : kind === 'farm' ? 'field' : 'wall';
  return `Cleared the rubble of the ${label} on the ${sideName(side)} side.`;
}

export function describeCapture(role, side) {
  const who = typeof role === 'string' && role ? role : 'subject';
  return `A ${who} was taken to the ${sideName(side)} camp.`;
}

export function describeRansom(role) {
  const who = typeof role === 'string' && role ? role : 'subject';
  return `Bought a ${who} back from the cage.`;
}

export function describeTheft(amount) {
  const coins = Math.max(0, Math.round(Number(amount) || 0));
  if (!coins) return 'A thief found the purse empty and left.';
  return `A thief lifted ${coins} coin from the purse.`;
}

export function describeRaidBurn() {
  return 'A field outside the wall was burned.';
}

export function describeDefuse(total) {
  return `A planted charge was defused with an arrow (${total} so far).`;
}

export function describeDawn({ day, structures, subjects, crown }) {
  const parts = [
    `${Math.max(0, Math.round(structures) || 0)} structures`,
    `${Math.max(0, Math.round(subjects) || 0)} subjects`,
    `${Math.max(0, Math.round(crown) || 0)}/5 crown`,
  ];
  return `Dawn on day ${Math.max(1, Math.round(day) || 1)}: ${parts.join(', ')}.`;
}
