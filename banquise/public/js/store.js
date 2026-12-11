// Mémoire de la colonie d'un LIVE à l'autre : nuits survécues, sauvetages, écharpe, jours de suite.
// Gardée dans le navigateur du PC qui fait tourner le jeu.

const KEY = 'banquise.colony.v1';
const LIMIT = 6000;

export function createStore(storage = safeStorage()) {
  let data = {};
  try { data = JSON.parse(storage?.getItem(KEY) || '{}') || {}; } catch { data = {}; }

  return {
    /** Renvoie la fiche d'un spectateur et met à jour sa série de jours de présence. */
    visit(id, today = dayString(new Date())) {
      const rec = data[id] || { nights: 0, best: 0, saves: 0, scarf: false, days: 0, lastDay: '' };
      if (rec.lastDay !== today) {
        rec.days = rec.lastDay === dayString(addDays(today, -1)) ? rec.days + 1 : 1;
        rec.lastDay = today;
      }
      data[id] = rec;
      return rec;
    },
    get(id) { return data[id] || null; },
    put(id, patch) { data[id] = { ...(data[id] || {}), ...patch }; },
    flush() {
      const ids = Object.keys(data);
      if (ids.length > LIMIT) {
        ids.sort((a, b) => String(data[b].lastDay).localeCompare(String(data[a].lastDay)));
        for (const id of ids.slice(LIMIT)) delete data[id];
      }
      try { storage?.setItem(KEY, JSON.stringify(data)); } catch { /* plein ou indisponible */ }
    },
    clear() { data = {}; try { storage?.removeItem(KEY); } catch { /* ignoré */ } },
    top(field, n) {
      return Object.entries(data).filter(([, r]) => r[field] > 0).sort((a, b) => b[1][field] - a[1][field]).slice(0, n);
    },
  };
}

export function dayString(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDays(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d + n);
}

function safeStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}
