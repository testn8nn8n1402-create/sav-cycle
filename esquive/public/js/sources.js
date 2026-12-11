// D'où viennent les spectateurs : serveur local (TikTok-Live-Connector), TikFinity, ou simulation.
import { normalize, createGiftTracker } from './normalize.js';

const SIM_NAMES = [
  'Lila.snow', 'tomtom_93', 'Inès', 'Kev le boss', 'mamie_ginette', 'yanis.off', 'Chloé', 'grosflocon',
  'Nour', 'theo.ptt', 'Sarah_B', 'Moussa', 'Léa la terreur', 'jules.zz', 'Camille', 'bouledeneige_pro',
  'Amir', 'Zoé', 'max_iceberg', 'Emma', 'Rayan', 'Manon', 'Hugo', 'Yasmine', 'Lucas.g', 'Jade',
  'Enzo', 'Lina', 'Nathan', 'Maëlys', 'Adam', 'Louise', 'pingouin_vnr', 'Malo', 'Sofia', 'Noah',
];
const SIM_GIFTS = [
  { coins: 1, name: 'Rose', weight: 70, streak: true },
  { coins: 30, name: 'Bonnet', weight: 20 },
  { coins: 199, name: 'Bonhomme', weight: 8 },
  { coins: 999, name: 'Tempête', weight: 2 },
];

export function createSources({ onEvent, onStatus, getSimViewers }) {
  let active = null;

  function set(kind) {
    active?.stop();
    active = null;
    if (kind === 'sim') active = simulation(onEvent, onStatus, getSimViewers);
    else if (kind === 'bridge') active = socket(bridgeUrl(), 'bridge', onEvent, onStatus);
    else if (kind === 'tikfinity') active = socket('ws://localhost:21213/', 'tikfinity', onEvent, onStatus);
    else onStatus({ source: 'none', state: 'off', detail: 'Aucune source' });
  }

  return { set };
}

function bridgeUrl() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/ws`;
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
        else if (msg.type === 'status') onStatus({ source, state: 'connected', detail: describe(msg.tiktok), tiktok: msg.tiktok });
      } else {
        const ev = normalize(String(msg.event || ''), msg.data, gifts);
        if (ev) onEvent(ev);
      }
    };
    ws.onclose = () => retry('connexion fermée');
    ws.onerror = () => { /* onclose suit toujours */ };
  };

  const retry = (why) => {
    if (stopped) return;
    onStatus({ source, state: 'error', detail: `${why}, nouvel essai…` });
    clearTimeout(timer);
    timer = setTimeout(open, 3000);
  };

  open();
  return {
    stop() {
      stopped = true;
      clearTimeout(timer);
      if (ws) { ws.onclose = null; ws.close(); }
    },
  };
}

function describe(t) {
  if (!t) return 'Serveur local';
  if (!t.user) return 'Serveur local (aucun compte TikTok indiqué)';
  const states = { connected: 'en direct', connecting: 'connexion…', offline: 'pas en LIVE', error: 'erreur' };
  return `@${t.user} · ${states[t.state] || t.state}${t.error ? ` (${t.error})` : ''}`;
}

function simulation(onEvent, onStatus, getViewers) {
  const crowd = SIM_NAMES.map((nick, i) => ({ id: `sim${i}`, handle: nick.toLowerCase().replace(/[^a-z0-9._]/g, ''), nick }));
  const pick = () => crowd[(Math.random() * crowd.length) | 0];
  const chance = (perSecond, dt) => Math.random() < perSecond * dt;
  let last = performance.now();

  onStatus({ source: 'sim', state: 'connected', detail: 'Simulation' });
  const id = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(0.5, (now - last) / 1000);
    last = now;
    const v = getViewers();
    if (v <= 0) return;
    if (chance(v * 0.035, dt)) onEvent({ kind: 'chat', user: pick(), text: '' });
    if (chance(v * 0.03, dt)) onEvent({ kind: 'like', user: pick(), likes: 1 + ((Math.random() * 15) | 0) });
    if (chance(v * 0.0015, dt)) onEvent({ kind: 'follow', user: pick() });
    if (chance(v * 0.0008, dt)) onEvent({ kind: 'share', user: pick() });
    if (chance(v * 0.0012, dt)) {
      const g = weighted(SIM_GIFTS);
      onEvent({ kind: 'gift', user: pick(), coins: g.coins, count: g.streak ? 1 + ((Math.random() * 4) | 0) : 1, giftName: g.name });
    }
  }, 100);

  return { stop: () => clearInterval(id) };
}

function weighted(list) {
  let r = Math.random() * list.reduce((s, x) => s + x.weight, 0);
  for (const x of list) if ((r -= x.weight) <= 0) return x;
  return list[0];
}
