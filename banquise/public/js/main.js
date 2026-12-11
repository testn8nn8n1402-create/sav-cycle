// Point d'entrée de LA BANQUISE : assemble colonie, rendu, musique, sources et panneau.
import { loadSettings, saveSettings, W, H } from './config.js';
import { createColony } from './colony.js';
import { createRenderer } from './render.js';
import { createSources } from './sources.js';
import { createAudio } from './audio.js';
import { createMusic } from './music.js';
import { createStore } from './store.js';

{
  const params = new URLSearchParams(location.search);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const demo = !local || params.has('demo');
  const cfg = loadSettings();
  const $ = (sel) => document.querySelector(sel);
  const canvas = $('#stage');
  canvas.width = W;
  canvas.height = H;

  const audio = createAudio();
  audio.sfxOn = cfg.sfx.on;
  const music = createMusic(audio, cfg);
  const store = createStore();
  const colony = createColony(cfg, audio.sfx, store);
  const you = { id: 'demo-toi', handle: 'toi', nick: 'Toi', avatar: '' };
  const renderer = createRenderer(canvas, cfg, colony, { youId: demo ? you.id : null });
  if (params.has('debug')) globalThis.banquise = { colony, cfg, music };
  let sourceKind = params.get('source') || (demo ? 'sim' : 'bridge');
  let sourceStatus = { source: 'none', state: 'off', detail: '' };
  let started = false;
  let fps = 60;

  const sources = createSources({
    onEvent: (ev) => colony.ingest(ev),
    onStatus: (st) => { sourceStatus = st; },
    getViewers: () => cfg.sim.viewers,
  });

  if (demo) {
    document.body.classList.add('demo');
    $('#start-text').textContent = 'Tape sur le jeu pour garder ton pingouin au chaud. Une foule simulée joue avec toi. Monte le son : la musique est composée en direct.';
    $('#go').textContent = 'Jouer la démo';
  }

  function begin() {
    if (started) return;
    started = true;
    audio.unlock();
    music.start();
    $('#start').hidden = true;
    sources.set(sourceKind);
    if (demo) colony.ingest({ kind: 'join', user: you });
    refresh();
  }
  $('#go').addEventListener('click', begin);

  // En démo, taper sur le jeu = liker pour son propre pingouin.
  canvas.addEventListener('pointerdown', () => {
    audio.unlock();
    if (demo && started) colony.ingest({ kind: 'like', user: you, likes: 3 });
  });

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    fps += ((dt > 0 ? 1 / dt : 60) - fps) * 0.05;
    if (started) colony.update(dt);
    music.setMood(colony.s.phase);
    renderer.draw(now, dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  setInterval(status, 500);

  // ——— Panneau ———
  const f = {
    sim: $('#sim'), vol: $('#vol'), sfx: $('#sfx'), day: $('#day'), night: $('#night'),
    photos: $('#photos'), namesrc: $('#namesrc'), hide: $('#hide'),
  };
  function refresh() {
    f.sim.value = cfg.sim.viewers;
    $('#sim-out').textContent = `${cfg.sim.viewers} spectateurs`;
    f.vol.value = cfg.music.volume;
    $('#vol-out').textContent = `${Math.round(cfg.music.volume * 100)} %`;
    f.sfx.checked = cfg.sfx.on;
    f.day.value = cfg.cycle.day;
    f.night.value = cfg.cycle.night;
    f.photos.checked = cfg.names.photos;
    f.namesrc.value = cfg.names.source;
    f.hide.checked = cfg.names.hide;
    for (const b of document.querySelectorAll('[data-source]')) {
      b.classList.toggle('on', b.dataset.source === sourceKind);
      if (demo && (b.dataset.source === 'bridge' || b.dataset.source === 'tikfinity')) b.hidden = true;
    }
    for (const b of document.querySelectorAll('[data-music]')) {
      b.classList.toggle('on', b.dataset.music === cfg.music.mode);
      if (demo && b.dataset.music === 'files') b.hidden = true;
    }
    status();
  }
  function status() {
    const s = colony.s;
    const c = colony.counts();
    const src = sourceStatus;
    const names = { bridge: 'Mon LIVE (serveur local)', tikfinity: 'TikFinity', sim: 'Simulation', none: 'Aucune' };
    $('#status').innerHTML = [
      `<span class="dot ${esc(src.state)}"></span><b>Spectateurs</b> · ${esc(names[src.source] || src.source)} · ${esc(src.detail || '')}`,
      `<b>Musique</b> · ${esc(music.state)}`,
      `<b>${s.phase === 'night' ? `Nuit ${s.night}` : 'Jour'}</b> · ${c.total} pingouins · ${c.warm} au chaud · ${c.frozen} gelés · record ${s.record}`,
      `<b>Reçus</b> ${s.totals.joins} arrivées · ${s.totals.likes} likes · ${s.totals.saves} sauvetages · ${Math.round(fps)} img/s`,
    ].map((l) => `<div>${l}</div>`).join('');
  }
  const save = () => { saveSettings(cfg); refresh(); };
  f.sim.addEventListener('input', () => { cfg.sim.viewers = +f.sim.value; save(); });
  f.vol.addEventListener('input', () => { music.setVolume(+f.vol.value); save(); });
  f.sfx.addEventListener('change', () => { cfg.sfx.on = audio.sfxOn = f.sfx.checked; save(); });
  f.day.addEventListener('change', () => { cfg.cycle.day = clampInt(f.day.value, 15, 120, 25); save(); });
  f.night.addEventListener('change', () => { cfg.cycle.night = clampInt(f.night.value, 30, 240, 75); save(); });
  f.photos.addEventListener('change', () => { cfg.names.photos = f.photos.checked; save(); });
  f.namesrc.addEventListener('change', () => { cfg.names.source = f.namesrc.value; save(); });
  f.hide.addEventListener('change', () => { cfg.names.hide = f.hide.checked; save(); });
  for (const b of document.querySelectorAll('[data-source]')) {
    b.addEventListener('click', () => { sourceKind = b.dataset.source; if (started) sources.set(sourceKind); refresh(); });
  }
  for (const b of document.querySelectorAll('[data-music]')) {
    b.addEventListener('click', async () => {
      cfg.music.mode = b.dataset.music;
      audio.unlock();
      if (cfg.music.mode === 'files') await music.refreshFiles();
      await music.start();
      save();
    });
  }
  const tester = (n) => ({ id: `test-${n}`, handle: `test${n}`, nick: `Test ${n}`, avatar: '' });
  let testN = 1;
  const tests = {
    join: () => colony.ingest({ kind: 'join', user: tester(testN++) }),
    like: () => colony.ingest({ kind: 'like', user: tester(1), likes: 15 }),
    follow: () => colony.ingest({ kind: 'follow', user: tester(1) }),
    share: () => colony.ingest({ kind: 'share', user: tester(1) }),
    g1: () => colony.ingest({ kind: 'gift', user: tester(1), coins: 1, count: 1, giftName: 'Rose' }),
    g100: () => colony.ingest({ kind: 'gift', user: tester(1), coins: 100, count: 1, giftName: 'Cadeau 100' }),
    g500: () => colony.ingest({ kind: 'gift', user: tester(1), coins: 500, count: 1, giftName: 'Cadeau 500' }),
  };
  for (const b of document.querySelectorAll('[data-test]')) b.addEventListener('click', () => { begin(); tests[b.dataset.test](); });
  $('#b-skip').addEventListener('click', () => colony.skip());
  $('#b-clear').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    if (btn.dataset.armed) { colony.clear(); delete btn.dataset.armed; btn.textContent = 'Vider la banquise'; return; }
    btn.dataset.armed = '1';
    btn.textContent = 'Confirmer';
    setTimeout(() => { delete btn.dataset.armed; btn.textContent = 'Vider la banquise'; }, 4000);
  });

  const togglePanel = () => { if (!demo) $('#panel').classList.toggle('open'); refresh(); };
  $('#gear').addEventListener('click', togglePanel);
  addEventListener('keydown', (e) => {
    if (e.target.closest('input, select')) return;
    const k = e.key.toLowerCase();
    if (k === 'h') togglePanel();
    else if (k === 'n') colony.skip();
    else if (k === 'm') { cfg.music.mode = cfg.music.mode === 'off' ? 'gen' : 'off'; audio.unlock(); music.start(); save(); }
    else if (k === 'f') { if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen?.().catch(() => {}); }
  });
  let uiTimer = 0;
  addEventListener('pointermove', () => {
    document.body.classList.remove('idle-ui');
    clearTimeout(uiTimer);
    uiTimer = setTimeout(() => document.body.classList.add('idle-ui'), 2500);
  });
  refresh();
  // ?auto : démarrage sans clic, pour un PC de LIVE qu'on ne touche pas (une fois tout le panneau prêt).
  if (params.has('auto')) begin();

  function esc(v) { return String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function clampInt(v, a, b, d) { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; }
}
