#!/usr/bin/env node
// Serveur local de LA BANQUISE : sert le jeu sur http://localhost:8787 et lui transmet
// en direct les arrivées, likes, abonnements, partages, commentaires et cadeaux de ton LIVE TikTok.
//
//   npm start -- --user ton_pseudo_tiktok
//
// La lecture du LIVE passe par TikTok-Live-Connector, une bibliothèque non officielle :
// elle lit seulement ce que n'importe quel spectateur voit, sans se connecter à ton compte.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { normalize, createGiftTracker } from './public/js/normalize.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const MUSIC = path.join(ROOT, 'musique');
const AUDIO = new Set(['.mp3', '.ogg', '.wav', '.m4a', '.aac', '.flac', '.opus']);
const args = parseArgs(process.argv.slice(2));
const PORT = Number(args.port || process.env.PORT || 8787);
const USER = String(args.user || process.env.TIKTOK_USER || '').replace(/^@/, '').replace(/^https?:\/\/(www\.)?tiktok\.com\/@/, '').replace(/\/.*$/, '');
const API_KEY = args.apikey || process.env.EULER_API_KEY || undefined;

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.opus': 'audio/ogg',
  '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac',
};

const tiktok = { user: USER, state: USER ? 'connecting' : 'idle', error: '', roomId: '' };

// ——— HTTP ———
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/status') return json(res, 200, { tiktok, clients: wss.clients.size });
  if (url.pathname === '/test' && req.method === 'POST') return testEvent(url, res);
  if (url.pathname === '/musique/list') return json(res, 200, listMusic());
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'méthode non permise' });

  let base = PUBLIC;
  let rel = decodeURIComponent(url.pathname);
  if (rel.startsWith('/musique/')) { base = MUSIC; rel = rel.slice('/musique'.length); }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(base, path.normalize(rel));
  if (!file.startsWith(base + path.sep)) return json(res, 403, { error: 'interdit' });
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return json(res, 404, { error: 'introuvable' });
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-cache' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
});

// ——— WebSocket vers le jeu ———
const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws) => ws.send(JSON.stringify({ type: 'status', tiktok })));
function broadcast(msg) {
  const data = JSON.stringify(msg);
  for (const c of wss.clients) if (c.readyState === 1) c.send(data);
}
function setState(state, error = '') {
  Object.assign(tiktok, { state, error });
  broadcast({ type: 'status', tiktok });
  log(`TikTok @${USER} : ${state}${error ? ` (${error})` : ''}`);
}

function testEvent(url, res) {
  const asked = url.searchParams.get('kind') || 'chat';
  const kind = asked === 'member' ? 'join' : asked;
  const nick = url.searchParams.get('name') || 'Test';
  const user = { id: `test-${nick}`, handle: 'test', nick, avatar: '' };
  const coins = Number(url.searchParams.get('coins') || 1);
  const ev = kind === 'gift' ? { kind, user, coins, count: 1, giftName: 'Test' }
    : kind === 'like' ? { kind, user, likes: 15 }
    : { kind, user, text: '' };
  broadcast({ type: 'event', event: ev });
  json(res, 200, { sent: ev });
}

// ——— Connexion au LIVE ———
async function connectTikTok() {
  let lib;
  try { lib = await import('tiktok-live-connector'); } catch (err) {
    setState('error', 'module tiktok-live-connector absent : lance « npm install »');
    return;
  }
  const { TikTokLiveConnection, WebcastEvent, ControlEvent } = lib;
  const gifts = createGiftTracker();
  let delay = 5000;
  let timer = null;
  let conn = null;

  const relay = (type) => (data) => {
    const ev = normalize(type, data, gifts);
    if (ev) broadcast({ type: 'event', event: ev });
  };

  const retry = (wait) => {
    const ms = wait ?? delay;
    clearTimeout(timer);
    timer = setTimeout(start, ms);
    delay = Math.min(delay * 2, 60_000);
    log(`Nouvel essai dans ${Math.round(ms / 1000)} s`);
  };

  async function start() {
    try { await conn?.disconnect(); } catch { /* déjà fermé */ }
    conn = new TikTokLiveConnection(USER, API_KEY ? { apiKey: API_KEY } : {});
    conn.on(WebcastEvent.MEMBER, relay('member'));
    conn.on(WebcastEvent.CHAT, relay('chat'));
    conn.on(WebcastEvent.GIFT, relay('gift'));
    conn.on(WebcastEvent.LIKE, relay('like'));
    conn.on(WebcastEvent.FOLLOW, relay('follow'));
    conn.on(WebcastEvent.SHARE, relay('share'));
    conn.on(WebcastEvent.STREAM_END, () => { setState('offline', 'LIVE terminé'); retry(30_000); });
    conn.on(ControlEvent.DISCONNECTED, () => { if (tiktok.state === 'connected') { setState('connecting', 'déconnecté'); retry(); } });
    conn.on(ControlEvent.ERROR, (e) => log(`Erreur TikTok : ${e?.info || e?.message || e}`));
    setState('connecting');
    try {
      const st = await conn.connect();
      tiktok.roomId = String(st?.roomId || '');
      delay = 5000;
      setState('connected');
    } catch (err) {
      const msg = String(err?.message || err).replace(/\s+/g, ' ');
      const offline = /offline|not live|UserOffline/i.test(`${err?.name} ${msg}`);
      setState(offline ? 'offline' : 'error', offline ? 'tu n’es pas encore en LIVE' : msg.slice(0, 160));
      retry(offline ? 30_000 : undefined);
    }
  }
  start();
}

server.listen(PORT, '127.0.0.1', () => {
  log(`LA BANQUISE est prête : ouvre http://localhost:${PORT} dans Chrome`);
  const n = listMusic().length;
  log(n ? `Dossier musique : ${n} morceau(x) disponibles (mode « Mes fichiers »)` : 'Musique : originale, générée par le jeu');
  if (USER) connectTikTok();
  else log('Aucun compte indiqué : le jeu tourne en local. Pour brancher ton LIVE : npm start -- --user ton_pseudo');
});

function listMusic() {
  try {
    return fs.readdirSync(MUSIC).filter((f) => AUDIO.has(path.extname(f).toLowerCase())).map((f) => `musique/${encodeURIComponent(f)}`);
  } catch { return []; }
}
function json(res, code, body) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}
function parseArgs(list) {
  const out = {};
  for (let i = 0; i < list.length; i++) {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(list[i]);
    if (!m) continue;
    out[m[1]] = m[2] ?? (list[i + 1] && !list[i + 1].startsWith('--') ? list[++i] : 'true');
  }
  return out;
}
function log(msg) { console.log(`[${new Date().toLocaleTimeString('fr-FR')}] ${msg}`); }
