// Point d'entrée : assemble la caméra, le jeu, le rendu, les sources d'événements et le panneau de l'hôte.
import { loadSettings, saveSettings, W, H } from './config.js';
import { createTracker } from './tracker.js';
import { createGame } from './game.js';
import { createRenderer } from './render.js';
import { createSources } from './sources.js';
import { createAudio } from './audio.js';

{
  const params = new URLSearchParams(location.search);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const demo = !local || params.has('demo');
  const cfg = loadSettings();
  cfg.debug = params.has('debug');

  const $ = (sel) => document.querySelector(sel);
  const canvas = $('#stage');
  canvas.width = W;
  canvas.height = H;

  const audio = createAudio();
  const tracker = createTracker(cfg, canvas);
  const game = createGame(cfg, tracker, audio);
  const renderer = createRenderer(canvas, cfg, game, tracker);
  const panel = $('#panel');
  let sourceStatus = { source: 'none', state: 'off', detail: '' };
  let sourceKind = params.get('source') || (demo ? 'sim' : 'bridge');
  let fps = 60;

  const sources = createSources({
    onEvent: (ev) => game.ingest(ev),
    onStatus: (st) => { sourceStatus = st; },
    getSimViewers: () => cfg.sim.viewers,
  });

  if (demo) document.body.classList.add('demo');
  if (demo) {
    $('#go-camera').hidden = true;
    $('#go-pointer').textContent = 'Jouer la démo';
    $('#go-pointer').classList.add('hot');
    $('#start-note').textContent = 'Bouge la souris ou le doigt pour esquiver. Un public simulé commente pour toi ; sur un vrai LIVE, ta tête devant la webcam sert de manette.';
  }

  // ——— Démarrage ———
  async function begin(withCamera) {
    audio.unlock();
    if (withCamera) {
      $('#start-note').textContent = 'Ouverture de la caméra et chargement du détecteur de visage…';
      const ok = await tracker.startCamera();
      if (!ok) {
        const note = $('#start-note');
        note.textContent = `${tracker.camera.detail}. Tu peux réessayer ou jouer à la souris.`;
        note.classList.add('err');
        return;
      }
    } else {
      tracker.usePointer();
    }
    $('#start').hidden = true;
    sources.set(sourceKind);
    refresh();
  }
  $('#go-camera').addEventListener('click', () => begin(true));
  $('#go-pointer').addEventListener('click', () => begin(false));

  // ——— Boucle ———
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    fps += ((dt > 0 ? 1 / dt : 60) - fps) * 0.05;
    tracker.update(dt, now);
    if ($('#start').hidden) game.update(dt, now);
    renderer.draw(now, dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  setInterval(status, 500);

  // ——— Panneau ———
  const fields = {
    sim: $('#sim'), zoom: $('#zoom'), offset: $('#offset'), duration: $('#duration'), hp: $('#hp'),
    likes: $('#likes'), namesrc: $('#namesrc'), hide: $('#hide'), auto: $('#auto'),
  };
  function refresh() {
    fields.sim.value = cfg.sim.viewers;
    $('#sim-out').textContent = `${cfg.sim.viewers} spectateurs`;
    fields.zoom.value = cfg.camera.zoom;
    $('#zoom-out').textContent = `${Math.round(cfg.camera.zoom * 100)} %`;
    fields.offset.value = cfg.camera.offsetY;
    $('#offset-out').textContent = `${cfg.camera.offsetY} px`;
    fields.duration.value = cfg.round.duration;
    fields.hp.value = cfg.round.hp;
    fields.likes.value = cfg.shield.likesNeeded;
    fields.namesrc.value = cfg.names.source;
    fields.hide.checked = cfg.names.hide;
    fields.auto.checked = cfg.round.autoStart;
    $('#b-mute').textContent = `Son : ${audio.muted ? 'coupé' : 'activé'}`;
    for (const b of document.querySelectorAll('[data-source]')) b.classList.toggle('on', b.dataset.source === sourceKind);
    for (const b of document.querySelectorAll('[data-control]')) b.classList.toggle('on', b.dataset.control === tracker.mode);
    for (const el of document.querySelectorAll('.cam-only')) el.hidden = tracker.mode !== 'camera';
    for (const b of document.querySelectorAll('[data-source="bridge"],[data-source="tikfinity"],[data-control="camera"]')) b.hidden = demo;
    status();
  }

  function status() {
    const s = game.s;
    const src = sourceStatus;
    const names = { bridge: 'Mon LIVE (serveur local)', tikfinity: 'TikFinity', sim: 'Simulation', none: 'Aucune' };
    const lines = [
      `<span class="dot ${esc(src.state)}"></span><b>Spectateurs</b> · ${esc(names[src.source] || src.source)} · ${esc(src.detail || '')}`,
      `<span class="dot ${esc(tracker.mode === 'camera' ? tracker.camera.state : 'connected')}"></span><b>Hôte</b> · ${esc(tracker.mode === 'camera' ? tracker.camera.detail : 'souris / doigt')}`,
      `<b>Manche</b> ${s.round} · série ×${s.streak} · record ×${s.best} · ${Math.round(fps)} img/s`,
      `<b>Reçus</b> ${s.totals.comments} commentaires · ${s.totals.likes} likes · ${s.totals.gifts} cadeaux · en attente ${s.queue.length + s.priority.length}`,
    ];
    $('#status').innerHTML = lines.map((l) => `<div>${l}</div>`).join('');
  }

  const save = () => { saveSettings(cfg); refresh(); };
  fields.sim.addEventListener('input', () => { cfg.sim.viewers = +fields.sim.value; save(); });
  fields.zoom.addEventListener('input', () => { cfg.camera.zoom = +fields.zoom.value; save(); });
  fields.offset.addEventListener('input', () => { cfg.camera.offsetY = +fields.offset.value; save(); });
  fields.duration.addEventListener('change', () => { cfg.round.duration = clampInt(fields.duration.value, 20, 180, 60); save(); });
  fields.hp.addEventListener('change', () => { cfg.round.hp = clampInt(fields.hp.value, 1, 10, 5); save(); });
  fields.likes.addEventListener('change', () => { cfg.shield.likesNeeded = clampInt(fields.likes.value, 20, 10000, 400); save(); });
  fields.namesrc.addEventListener('change', () => { cfg.names.source = fields.namesrc.value; save(); });
  fields.hide.addEventListener('change', () => { cfg.names.hide = fields.hide.checked; save(); });
  fields.auto.addEventListener('change', () => { cfg.round.autoStart = fields.auto.checked; save(); });

  for (const b of document.querySelectorAll('[data-source]')) {
    b.addEventListener('click', () => { sourceKind = b.dataset.source; sources.set(sourceKind); refresh(); });
  }
  for (const b of document.querySelectorAll('[data-control]')) {
    b.addEventListener('click', async () => {
      if (b.dataset.control === 'camera') await tracker.startCamera();
      else tracker.usePointer();
      refresh();
    });
  }

  const tester = { id: 'test-viewer', handle: 'test', nick: 'Test' };
  const tests = {
    chat: () => game.ingest({ kind: 'chat', user: { ...tester, id: `test-${Math.random()}` }, text: '' }),
    like: () => game.ingest({ kind: 'like', user: tester, likes: 100 }),
    follow: () => game.ingest({ kind: 'follow', user: tester }),
    share: () => game.ingest({ kind: 'share', user: tester }),
    g1: () => game.ingest({ kind: 'gift', user: tester, coins: 1, count: 1, giftName: 'Rose' }),
    g10: () => game.ingest({ kind: 'gift', user: tester, coins: 10, count: 1, giftName: 'Cadeau 10' }),
    g100: () => game.ingest({ kind: 'gift', user: tester, coins: 100, count: 1, giftName: 'Cadeau 100' }),
    g500: () => game.ingest({ kind: 'gift', user: tester, coins: 500, count: 1, giftName: 'Cadeau 500' }),
  };
  for (const b of document.querySelectorAll('[data-test]')) b.addEventListener('click', () => { audio.unlock(); tests[b.dataset.test](); });

  $('#b-toggle').addEventListener('click', () => { audio.unlock(); game.toggle(); });
  $('#b-next').addEventListener('click', () => game.next());
  $('#b-mute').addEventListener('click', () => { audio.toggle(); refresh(); });
  $('#b-reset').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    if (btn.dataset.armed) { game.reset(); delete btn.dataset.armed; btn.textContent = 'Remettre le classement à zéro'; return; }
    btn.dataset.armed = '1';
    btn.textContent = 'Confirmer la remise à zéro';
    setTimeout(() => { delete btn.dataset.armed; btn.textContent = 'Remettre le classement à zéro'; }, 4000);
  });

  const togglePanel = () => { if (!demo) panel.classList.toggle('open'); refresh(); };
  $('#gear').addEventListener('click', togglePanel);
  canvas.addEventListener('pointerdown', () => audio.unlock());

  addEventListener('keydown', (e) => {
    if (e.target.closest('input, select')) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); audio.unlock(); game.toggle(); }
    else if (k === 'n') game.next();
    else if (k === 'm') { audio.toggle(); refresh(); }
    else if (k === 'h') togglePanel();
    else if (k === 'd') cfg.debug = !cfg.debug;
    else if (k === 'f') { if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen?.().catch(() => {}); }
    else if (k === 'r' && e.shiftKey) game.reset();
  });

  // Le bouton Réglages disparaît quand la souris ne bouge plus, pour ne pas apparaître dans le LIVE.
  let uiTimer = 0;
  addEventListener('pointermove', () => {
    document.body.classList.remove('idle-ui');
    clearTimeout(uiTimer);
    uiTimer = setTimeout(() => document.body.classList.add('idle-ui'), 2500);
  });

  refresh();

  function esc(v) {
    return String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function clampInt(v, a, b, fallback) {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : fallback;
  }
}
