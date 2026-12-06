// Daytime events. One may fire at dawn, before the monarch gets to spend the
// day. Events are meant to change the shape of a run: extra hands, lost
// daylight, a scouted wave, or a harder night.
//
// Each event exposes `apply(scene)` which mutates the scene and returns a
// short summary for the event card.

export const EVENT_CHANCE = 0.66;

export const EVENTS = [
  {
    id: 'refugees',
    weight: 3,
    minDay: 2,
    kind: 'good',
    title: 'Refugees on the road',
    text: 'A family walks out of the treeline with nothing but their hands.',
    apply(scene) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const n = 1 + (Math.random() < 0.35 ? 1 : 0);
      for (let i = 0; i < n; i += 1) {
        scene.spawnVagrant(side, 0);
      }
      return {
        title: 'Refugees on the road',
        text: `${n} wanderer${n > 1 ? 's have' : ' has'} joined the camp at the ${side < 0 ? 'west' : 'east'} edge. Recruit them before nightfall.`,
        kind: 'good',
      };
    },
  },
  {
    id: 'cart',
    weight: 3,
    minDay: 2,
    kind: 'good',
    title: 'An abandoned cart',
    text: 'A merchant fled and left a cart on the road.',
    apply(scene) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const coins = 3;
      for (let i = 0; i < coins; i += 1) {
        scene.spawnCoin(scene.keepX + side * (120 + i * 18 + Math.random() * 8));
      }
      return {
        title: 'An abandoned cart',
        text: `${coins} coin spilled across the ${side < 0 ? 'west' : 'east'} road. Collect it before the Greed does.`,
        kind: 'good',
      };
    },
  },
  {
    id: 'harvest',
    weight: 3,
    minDay: 3,
    kind: 'good',
    title: 'A good harvest',
    text: 'The fields came in heavier than anyone dared hope.',
    apply(scene) {
      const farms = scene.buildings.filter((b) => b.kind === 'farm' && b.active);
      if (!farms.length) {
        scene.spawnCoin(scene.keepX - 26);
        scene.spawnCoin(scene.keepX + 26);
        return {
          title: 'A good harvest',
          text: 'With no fields sown, the kingdom still gathers 2 coin in tribute.',
          kind: 'good',
        };
      }
      farms.forEach((farm) => scene.spawnCoin(farm.x + (farm.side > 0 ? -20 : 20)));
      farms.forEach((farm) => scene.spawnCoin(farm.x + (farm.side > 0 ? -32 : 32)));
      return {
        title: 'A good harvest',
        text: `Every field paid twice over — ${farms.length * 2} coin waiting at the farms.`,
        kind: 'good',
      };
    },
  },
  {
    id: 'scouts',
    weight: 3,
    minDay: 4,
    kind: 'good',
    title: 'Scouts return',
    text: 'Riders come back from the treeline with news of the road.',
    apply(scene) {
      scene.scoutDetail = true;
      scene.refreshScout();
      return {
        title: 'Scouts return',
        text: 'Your scouts counted the Greed on both roads. Tonight\'s wave is now fully marked on the watch panel.',
        kind: 'good',
      };
    },
  },
  {
    id: 'merchant',
    weight: 2,
    minDay: 4,
    kind: 'neutral',
    title: 'A merchant caravan',
    text: 'A trader offers seasoned hands for coin.',
    modal: true,
    apply(scene) {
      scene.showMerchant();
      return { modal: true };
    },
  },
  {
    id: 'plague',
    weight: 2,
    minDay: 5,
    kind: 'danger',
    title: 'Fever in the lanes',
    text: 'A sickness moves through the huts.',
    apply(scene) {
      scene.modifiers.workSpeed = 0.6;
      return {
        title: 'Fever in the lanes',
        text: 'Villagers work at little more than half speed today. Fields and repairs will lag.',
        kind: 'danger',
      };
    },
  },
  {
    id: 'eclipse',
    weight: 2,
    minDay: 6,
    kind: 'danger',
    title: 'A dim sky',
    text: 'The light thins early and the shadows stretch the wrong way.',
    apply(scene) {
      scene.modifiers.dayLength = 0.62;
      return {
        title: 'A dim sky',
        text: 'Nightfall comes early — you have only about 37 seconds of daylight to prepare.',
        kind: 'danger',
      };
    },
  },
  {
    id: 'omen',
    weight: 2,
    minDay: 8,
    kind: 'danger',
    title: 'An omen',
    text: 'The Greed are massing. Something large walks with them.',
    apply(scene) {
      scene.addToWave('brute', 1);
      return {
        title: 'An omen',
        text: 'An extra Brute has joined tonight\'s assault. The watch panel has been updated.',
        kind: 'danger',
      };
    },
  },
];

// Weighted pick that respects the day gate and refuses to repeat last dawn's
// event, so a run never sees the same card twice in a row.
export function pickEvent({ day, lastId = null, rng = Math.random }) {
  const pool = EVENTS.filter((event) => day >= event.minDay && event.id !== lastId);
  if (!pool.length) return null;
  const total = pool.reduce((sum, event) => sum + event.weight, 0);
  let roll = rng() * total;
  for (const event of pool) {
    roll -= event.weight;
    if (roll <= 0) return event;
  }
  return pool[pool.length - 1];
}

export function isEventDay(rng = Math.random) {
  return rng() < EVENT_CHANCE;
}

// Small helper used by the merchant modal so the numbers live in one place.
export const MERCHANT = {
  cost: 6,
  archers: 2,
};

export function merchantText() {
  return `Two archers, already drilled, for ${MERCHANT.cost} coin. They will take their posts at dusk.`;
}

export const DEFAULT_MODIFIERS = { workSpeed: 1, dayLength: 1, farmBonus: 0 };
