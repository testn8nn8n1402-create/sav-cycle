// Réglages par défaut d'ESQUIVE. Le panneau hôte (touche H) en modifie une partie
// et les garde dans le navigateur ; tout le reste se change ici.

export const DEFAULTS = {
  round: {
    duration: 60,      // secondes à survivre
    hp: 5,             // vies de l'hôte par manche
    countdown: 3,
    endScreen: 5,      // écran « ENSEVELI » / « SURVÉCU »
    board: 8,          // classement entre deux manches
    autoStart: true,   // démarre seul dès que l'hôte est détecté
  },

  // Une boule par commentaire : c'est l'action gratuite, le cœur du jeu.
  throw: {
    perUserCooldown: 1.5, // un même spectateur ne peut pas tout monopoliser
    queueMax: 80,         // au-delà, les plus anciens commentaires sont oubliés
    maxWait: 12,          // secondes de jeu max entre un commentaire et sa boule
    flight: 1.7,          // secondes entre le lancer et l'impact (niveau 1)
    gap: 0.42,            // délai minimal entre deux lancers
    concurrency: 4,       // boules en vol en même temps au départ
    concurrencyMax: 11,
  },

  difficulty: {
    perStreak: 0.08, // +8 % de vitesse par manche survécue d'affilée
    max: 1.8,
  },

  // Les likes remplissent le bouclier de l'hôte : l'équipe « défense » est gratuite aussi.
  shield: { likesNeeded: 400, duration: 6 },

  // Effets des cadeaux : fixes, affichés à l'écran, sans aucun hasard ni lot à gagner.
  // `min` = valeur unitaire du cadeau en pièces TikTok.
  gifts: [
    { min: 500, type: 'blizzard', label: 'Blizzard', desc: '6 s de tempête' },
    { min: 100, type: 'avalanche', label: 'Avalanche', desc: 'un mur, une seule brèche' },
    { min: 10, type: 'giant', label: 'Boule géante', desc: '2 dégâts' },
    { min: 1, type: 'ice', label: 'Boule glacée', desc: 'très rapide' },
  ],
  giftCap: 25, // boules max générées par un seul envoi groupé

  // Anti-« LIVE sans hôte » : le jeu se met en pause si personne n'est devant la caméra.
  absence: { pauseAfter: 8, resumeAfter: 0.8, pointerPauseAfter: 45 },

  camera: { zoom: 0.62, offsetY: -120, mirror: true },

  names: {
    source: 'nickname', // 'nickname' ou 'handle' (@identifiant)
    max: 16,
    hide: false,
    // Liste volontairement courte : complète-la avec les mots à bannir de ton LIVE.
    blocklist: ['nazi', 'hitler', 'pute', 'salope', 'encul', 'nigg', 'negro', 'pédé', 'fdp', 'whore', 'slut', 'fuck', 'porn', 'sex'],
  },

  sim: { viewers: 60 },
};

// Zones sûres d'un LIVE TikTok vertical (1080 × 1920) : l'appli couvre le haut,
// les commentaires en bas à gauche et les boutons en bas.
export const SAFE = { top: 200, bottom: 1240, side: 40 };

export const W = 1080;
export const H = 1920;

const KEY = 'esquive.settings.v1';

export function loadSettings() {
  const cfg = structuredClone(DEFAULTS);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved) deepMerge(cfg, saved);
  } catch { /* stockage indisponible : on garde les valeurs par défaut */ }
  return cfg;
}

export function saveSettings(cfg) {
  const keep = {
    round: { duration: cfg.round.duration, hp: cfg.round.hp, autoStart: cfg.round.autoStart },
    shield: { likesNeeded: cfg.shield.likesNeeded },
    camera: { zoom: cfg.camera.zoom, offsetY: cfg.camera.offsetY },
    names: { hide: cfg.names.hide, source: cfg.names.source },
    sim: { viewers: cfg.sim.viewers },
  };
  try { localStorage.setItem(KEY, JSON.stringify(keep)); } catch { /* ignoré */ }
}

function deepMerge(into, from) {
  for (const [k, v] of Object.entries(from)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && into[k] && typeof into[k] === 'object') deepMerge(into[k], v);
    else if (k in into) into[k] = v;
  }
}
