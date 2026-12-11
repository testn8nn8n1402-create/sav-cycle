// D'où viennent les spectateurs : serveur local (ton LIVE), TikFinity, ou une foule simulée.
import { normalize, createGiftTracker } from './normalize.js';

const NAMES = [
  'Lila.snow', 'tomtom_93', 'Inès', 'Kev le boss', 'mamie_ginette', 'yanis.off', 'Chloé', 'grosflocon', 'Nour', 'theo.ptt',
  'Sarah_B', 'Moussa', 'Léa', 'jules.zz', 'Camille', 'bouledeneige', 'Amir', 'Zoé', 'max_iceberg', 'Emma', 'Rayan', 'Manon',
  'Hugo', 'Yasmine', 'Lucas.g', 'Jade', 'Enzo', 'Lina', 'Nathan', 'Maëlys', 'Adam', 'Louise', 'pingouin_vnr', 'Malo', 'Sofia',
  'Noah', 'Ambre', 'Ilyes', 'Romane', 'Sacha', 'Anaïs', 'Bilal', 'Clara', 'Djibril', 'Elsa', 'Farah', 'Gabin', 'Hana', 'Ismaël',
  'Jeanne', 'Kenza', 'Liam', 'Mila', 'Naël', 'Océane', 'Paul', 'Rose', 'Sami', 'Tess', 'Ulysse', 'Victor', 'Wassim', 'Yanis',
];
const GIFTS = [
  { coins: 1, name: 'Rose', weight: 75, streak: true },
  { coins: 30, name: 'Bonnet', weight: 15 },
  { coins: 199, name: 'Feu', weight: 8 },
  { coins: 999, name: 'Aurore', weight: 2 },
];

export function createSources({ onEvent, onStatus, getViewers }) {
  let active = null;
  return {
    set(kind) {
      active?.stop();
      active = null;
      if (kind === 'sim') active = simulation(onEvent, onStatus, getViewers);
      else if (kind === 'bridge') active = socket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`, 'bridge', onEvent, onStatus);
      else if (kind === 'tikfinity') active = socket('ws://localhost:21213/', 'tikfinity', onEvent, onStatus);
      else onStatus({ source: 'none', state: 'off', detail: 'Aucune source' });
    },
  };
}

function socket(url, source, onEvent, onStatus) {
  let ws = null;
  let timer = 0;
  let stopped = false;
  const gifts = createGiftTracker();
  const open = () => {
    if (stopped) return;
    onStatus({ source, state: 'connecting', detail: url });
    try { ws = new WebSocket(url); } catch (err) { retry(String(err)); return; }
    ws.onopen = () => onStatus({ source, state: 'connected', detail: source === 'tikfinity' ? 'TikFinity' : 'Serveur local' });
    ws.onmessage = (m) => {
      let msg;
      try { msg = JSON.parse(m.data); } catch { return; }
      if (source === 'bridge') {
        if (msg.type === 'event' && msg.event) onEvent(msg.event);
        else if (msg.type === 'status') onStatus({ source, state: 'connected', detail: describe(msg.tiktok) });
      } else {
        const ev = normalize(String(msg.event || ''), msg.data, gifts);
        if (ev) onEvent(ev);
      }
    };
    ws.onclose = () => retry('connexion fermée');
  };
  const retry = (why) => {
    if (stopped) return;
    onStatus({ source, state: 'error', detail: `${why}, nouvel essai…` });
    clearTimeout(timer);
    timer = setTimeout(open, 3000);
  };
  open();
  return { stop() { stopped = true; clearTimeout(timer); if (ws) { ws.onclose = null; ws.close(); } } };
}

function describe(t) {
  if (!t?.user) return 'Serveur local (aucun compte TikTok indiqué)';
  const states = { connected: 'en direct', connecting: 'connexion…', offline: 'pas en LIVE', error: 'erreur' };
  return `@${t.user} · ${states[t.state] || t.state}${t.error ? ` (${t.error})` : ''}`;
}

// Une foule crédible : des gros tappeurs, des tappeurs du dimanche, et beaucoup de spectateurs muets.
function simulation(onEvent, onStatus, getViewers) {
  const crowd = [];
  let last = performance.now();
  let serial = 0;
  onStatus({ source: 'sim', state: 'connected', detail: 'Foule simulée' });
  const id = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(0.5, (now - last) / 1000);
    last = now;
    const target = getViewers();
    if (crowd.length < target && Math.random() < dt * Math.max(1.5, target / 25)) {
      const nick = NAMES[serial % NAMES.length] + (serial >= NAMES.length ? `_${Math.floor(serial / NAMES.length)}` : '');
      const v = { user: { id: `sim${serial}`, handle: nick.toLowerCase(), nick, avatar: '' }, rate: [0, 0, 0.05, 0.12, 0.25, 0.5][(Math.random() * 6) | 0] };
      serial++;
      crowd.push(v);
      onEvent({ kind: 'join', user: v.user });
    }
    while (crowd.length > target) crowd.splice((Math.random() * crowd.length) | 0, 1);
    for (const v of crowd) {
      if (Math.random() < v.rate * dt) onEvent({ kind: 'like', user: v.user, likes: 1 + ((Math.random() * 15) | 0) });
    }
    const pick = () => crowd[(Math.random() * crowd.length) | 0]?.user;
    if (crowd.length && Math.random() < dt * crowd.length * 0.001) onEvent({ kind: 'follow', user: pick() });
    if (crowd.length && Math.random() < dt * crowd.length * 0.0004) onEvent({ kind: 'share', user: pick() });
    if (crowd.length && Math.random() < dt * crowd.length * 0.0006) {
      const g = weighted(GIFTS);
      onEvent({ kind: 'gift', user: pick(), coins: g.coins, count: g.streak ? 1 + ((Math.random() * 3) | 0) : 1, giftName: g.name });
    }
  }, 100);
  return { stop: () => clearInterval(id) };
}

function weighted(list) {
  let r = Math.random() * list.reduce((n, x) => n + x.weight, 0);
  for (const x of list) if ((r -= x.weight) <= 0) return x;
  return list[0];
}
