// Réglages de LA BANQUISE. Le panneau (touche H) en modifie une partie et les garde dans le navigateur.

export const DEFAULTS = {
  cycle: {
    day: 25,      // secondes de jour (dont l'écran des résultats)
    night: 75,    // secondes de nuit polaire
    results: 11,  // écran de l'aube au début du jour
    crack: 0.85,  // probabilité d'une fissure pendant la nuit
  },

  heat: {
    start: 75,       // chaleur d'un pingouin qui arrive
    perLike: 3,      // chaleur gagnée par like (tap) pour son propre pingouin
    neighbor: 0.5,   // chaleur donnée à chaque voisin proche, par like
    spillCap: 1,     // chaleur maximale reçue des voisins, par seconde
    neighbors: 6,    // nombre de voisins réchauffés
    selfThaw: 1.5,   // dégel par like quand son propre pingouin est gelé
    thawNeed: 30,    // points de dégel pour sortir de la glace
    revive: 35,      // chaleur après un dégel
    drain: 5,        // perte par seconde la nuit (augmente au fil de la nuit, et avec le vent)
    dayRegen: 5,     // récupération par seconde le jour
    huddle: 0.07,    // -7 % de perte par voisin collé
    huddleMax: 0.45,
    target: 0.3,     // part de la colonie gelée visée en fin de nuit (le vent s'ajuste pour y arriver)
    comment: 5,      // un commentaire réchauffe un peu (sans être nécessaire)
  },

  colony: { max: 400, leaveAfter: 2 }, // retiré après 2 nuits gelé sans aucun tap

  // Objectif d'une fissure = rythme de likes actuel × durée × effort (au moins base + 5 par pingouin coupé).
  crack: { window: 12, base: 15, perPenguin: 5, effort: 0.85, max: 20000 },

  // Effets fixes et affichés, sans hasard ni lot. `min` = valeur unitaire en pièces TikTok.
  gifts: [
    { min: 500, type: 'aurora', label: 'Aurore boréale', desc: 'dégèle et réchauffe toute la colonie' },
    { min: 100, type: 'fire', label: 'Feu de camp', desc: 'réchauffe tout autour pendant 25 s' },
    { min: 1, type: 'fish', label: 'Poisson chaud', desc: '+25 de chaleur pour toi et tes voisins' },
  ],

  music: { mode: 'gen', volume: 0.35 },
  sfx: { on: true },

  names: {
    source: 'nickname',
    max: 14,
    hide: false,
    photos: true,
    blocklist: ['nazi', 'hitler', 'pute', 'salope', 'encul', 'nigg', 'negro', 'pédé', 'fdp', 'whore', 'slut', 'fuck', 'porn', 'sex'],
  },

  sim: { viewers: 90 },
};

export const W = 1080;
export const H = 1920;
// La banquise : une ellipse au centre de l'écran, hors des zones couvertes par l'appli TikTok.
export const FLOE = { cx: 540, cy: 850, rx: 490, ry: 360 };
export const SAFE = { top: 200, bottom: 1240 };

const KEY = 'banquise.settings.v1';

export function loadSettings() {
  const cfg = structuredClone(DEFAULTS);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved) deepMerge(cfg, saved);
  } catch { /* stockage indisponible */ }
  return cfg;
}

export function saveSettings(cfg) {
  const keep = {
    cycle: { day: cfg.cycle.day, night: cfg.cycle.night },
    music: cfg.music,
    sfx: cfg.sfx,
    names: { hide: cfg.names.hide, source: cfg.names.source, photos: cfg.names.photos },
    sim: cfg.sim,
  };
  try { localStorage.setItem(KEY, JSON.stringify(keep)); } catch { /* ignoré */ }
}

function deepMerge(into, from) {
  for (const [k, v] of Object.entries(from)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && into[k] && typeof into[k] === 'object') deepMerge(into[k], v);
    else if (k in into) into[k] = v;
  }
}
