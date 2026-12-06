const KEY = 'boilerplate-kingdom.save.v1';

export function saveGame(data) {
  try {
    const payload = { ...data, savedAt: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(payload));
    return true;
  } catch (err) {
    console.warn('[kingdom] could not save', err);
    return false;
  }
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || (data.version !== 1 && data.version !== 2) || typeof data.day !== 'number') return null;

    // A version 1 save simply has no captives, ruins or run statistics yet.
    if (!Array.isArray(data.buildings)) data.buildings = [];
    if (!Array.isArray(data.ruins)) data.ruins = [];
    if (!Array.isArray(data.prisoners)) data.prisoners = [];
    if (!data.villagers) data.villagers = { builder: 0, archer: 0, farmer: 0 };
    if (!data.stats) data.stats = {};
    data.version = 2;
    return data;
  } catch (err) {
    console.warn('[kingdom] could not read save', err);
    return null;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(KEY);
  } catch (err) {
    console.warn('[kingdom] could not clear save', err);
  }
}
