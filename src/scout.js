// Turns a wave plan into something the HUD can read at a glance.
//
// A plain report (available every day) gives the size of the coming night and
// a threat rating. A detailed report, bought from the `scouts` daytime event,
// adds the exact composition and which flank is hit.

import { ENEMY_TYPES } from './config.js';

export const THREAT_BANDS = [
  { max: 0, label: 'Quiet', tone: 'calm', note: 'No Greed in the treeline.' },
  { max: 5, label: 'Light', tone: 'calm', note: 'A handful. One wall will hold.' },
  { max: 12, label: 'Rising', tone: 'wary', note: 'They are testing the line.' },
  { max: 22, label: 'Heavy', tone: 'wary', note: 'Hold both flanks. Keep archers posted.' },
  { max: 34, label: 'Severe', tone: 'grave', note: 'Expect a breach. Keep coin for repairs.' },
  { max: Infinity, label: 'Siege', tone: 'grave', note: 'Everything they have, at once.' },
];

export function threatBand(threat) {
  return THREAT_BANDS.find((band) => threat <= band.max) || THREAT_BANDS[THREAT_BANDS.length - 1];
}

const FLANK_TEXT = {
  both: 'Both flanks',
  west: 'West road',
  east: 'East road',
  none: 'No approach',
};

export function flankLabel(plan) {
  return FLANK_TEXT[plan.flanks] || FLANK_TEXT.none;
}

// Chips are ordered by how much attention each type deserves: chargers and
// saboteurs first, so a sapper is impossible to miss in the report.
const CHIP_ORDER = ['sapper', 'climber', 'thief', 'brute', 'stalker', 'shade'];

export function scoutChips(plan, detailed) {
  if (!detailed) {
    return [{ type: 'unknown', label: 'Unscouted', count: plan.count, unknown: true }];
  }
  return CHIP_ORDER.filter((type) => plan.totals[type]).map((type) => ({
    type,
    label: ENEMY_TYPES[type].label,
    count: plan.totals[type],
    unknown: false,
  }));
}

export function buildReport(plan, detailed) {
  const band = threatBand(plan.threat);
  const chips = scoutChips(plan, detailed);

  let note = band.note;
  if (plan.count === 0) note = 'A quiet night. Use it to build.';
  else if (detailed) note = `${flankLabel(plan)} · ${plan.count} of the Greed`;

  return {
    day: plan.day,
    count: plan.count,
    threat: plan.threat,
    label: band.label,
    tone: band.tone,
    note,
    flank: flankLabel(plan),
    detailed,
    chips,
  };
}

// A single line the monarch can read in the toast stream when dawn breaks.
export function reportLine(report) {
  if (report.count === 0) return 'Scouts report a quiet night ahead. No movement in the treeline.';
  const kinds = report.detailed
    ? report.chips.map((chip) => `${chip.count} ${chip.label.toLowerCase()}`).join(', ')
    : `${report.count} shapes`;
  return `Scouts: ${kinds} — ${report.flank.toLowerCase()} tonight. ${report.label}.`;
}
