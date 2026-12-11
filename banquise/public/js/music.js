// Musique de fond qui tourne en boucle.
// Par défaut : une musique ORIGINALE générée en direct (rythme afro / dembow à 100 BPM, Am-F-C-G),
// donc sans aucun droit d'auteur. Le jour elle est pleine ; la nuit elle s'assombrit et le vent se lève.
// Option : lire en boucle les fichiers du dossier musique/ (à réserver aux morceaux dont tu as les droits).

const BPM = 100;
const STEP = 60 / BPM / 4;
const PROG = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // La m, Fa, Do, Sol
const ROOTS = [45, 41, 36, 43];
const SCALE = [69, 72, 74, 76, 79, 81, 84]; // pentatonique de La mineur
const RHYTHMS = [
  [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0],
  [1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0],
  [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0],
];

export function createMusic(audio, cfg) {
  let mood = 'day';
  let timer = 0;
  let step = 0;
  let bar = 0;
  let next = 0;
  let motif = makeMotif(1);
  let chain = null;
  let wind = null;
  let el = null;
  let files = [];
  let fileIdx = 0;
  let state = 'Musique coupée';

  function ensureChain() {
    const ctx = audio.ctx;
    if (!ctx || chain) return Boolean(chain);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 12000;
    const gain = ctx.createGain();
    gain.gain.value = 0.9;
    filter.connect(gain).connect(audio.musicBus);
    chain = { filter, gain };
    // vent de la nuit : bruit filtré qui ondule
    const src = ctx.createBufferSource();
    src.buffer = audio.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 500;
    bp.Q.value = 0.7;
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 0.13;
    depth.gain.value = 300;
    lfo.connect(depth).connect(bp.frequency);
    const wg = ctx.createGain();
    wg.gain.value = 0;
    src.connect(bp).connect(wg).connect(audio.musicBus);
    src.start();
    lfo.start();
    wind = wg;
    return true;
  }

  function apply() {
    const ctx = audio.ctx;
    if (!ctx) return;
    audio.musicBus.gain.setTargetAtTime(cfg.music.mode === 'off' ? 0 : cfg.music.volume, ctx.currentTime, 0.2);
    if (!ensureChain()) return;
    const night = mood === 'night';
    chain.filter.frequency.setTargetAtTime(night ? 900 : 12000, ctx.currentTime, 1.2);
    wind.gain.setTargetAtTime(night && cfg.music.mode !== 'off' ? 0.22 : 0, ctx.currentTime, 1.5);
  }

  async function start() {
    if (!audio.ctx) return;
    apply();
    clearInterval(timer);
    stopFiles();
    if (cfg.music.mode === 'files') {
      if (!files.length) files = await listFiles();
      if (files.length) { playFile(); return; }
      state = 'Dossier musique vide : musique originale à la place';
    }
    if (cfg.music.mode === 'off') { state = 'Musique coupée'; return; }
    if (cfg.music.mode !== 'files' || !files.length) {
      if (cfg.music.mode === 'gen') state = 'Musique originale générée (sans droits)';
      next = audio.ctx.currentTime + 0.1;
      timer = setInterval(schedule, 25);
    }
  }

  function schedule() {
    const ctx = audio.ctx;
    while (next < ctx.currentTime + 0.15) {
      play(step, next);
      next += STEP;
      step = (step + 1) % 16;
      if (step === 0) {
        bar++;
        if (bar % 8 === 0) motif = makeMotif(bar / 8 + 1);
      }
    }
  }

  function play(st, t) {
    const night = mood === 'night';
    const chord = PROG[bar % 4];
    const root = ROOTS[bar % 4];
    if (night ? st === 0 || st === 8 : st % 4 === 0) kick(t, night ? 0.55 : 0.85);
    if (!night && [3, 6, 11, 14].includes(st)) clap(t);
    if (night && st === 12) clap(t, 0.25);
    if (!night && st % 2 === 0) hat(t, st % 4 === 2 ? 0.16 : 0.08);
    if (night && st % 4 === 2) hat(t, 0.05);
    if ((night ? [0, 8] : [0, 3, 8, 11]).includes(st)) bass(t, root + (st === 3 || st === 11 ? 7 : 0), STEP * 2.5);
    if (st === 0) pad(t, chord, STEP * 16, night);
    const variation = bar % 8 >= 4 ? 1 : 0;
    if (motif[st] >= 0 && (!night || bar % 2 === 1)) {
      const n = SCALE[Math.min(SCALE.length - 1, motif[st] + variation)];
      pluck(t, night ? n - 12 : n, night ? 0.08 : 0.16);
    }
  }

  // ——— Instruments ———
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  function voice(type, f, t, dur, vol, dest = chain.filter) {
    const ctx = audio.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }
  function kick(t, vol) {
    const o = voice('sine', 140, t, 0.22, vol);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
  }
  function noise(t, dur, type, freq, vol) {
    const ctx = audio.ctx;
    const src = ctx.createBufferSource();
    src.buffer = audio.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(chain.filter);
    src.start(t, Math.random(), dur + 0.02);
  }
  function clap(t, vol = 0.45) {
    noise(t, 0.13, 'bandpass', 1600, vol);
    voice('triangle', 210, t, 0.06, vol * 0.4);
  }
  function hat(t, vol) { noise(t, 0.045, 'highpass', 7500, vol); }
  function bass(t, m, dur) {
    voice('sine', hz(m), t, dur, 0.42);
    voice('square', hz(m), t, dur * 0.6, 0.04);
  }
  function pad(t, notes, dur, night) {
    const ctx = audio.ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = night ? 650 : 1500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(night ? 0.05 : 0.04, t + 0.35);
    g.gain.setValueAtTime(night ? 0.05 : 0.04, t + dur - 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    lp.connect(g).connect(chain.filter);
    for (const m of notes) {
      for (const cents of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = hz(m);
        o.detune.value = cents;
        o.connect(lp);
        o.start(t);
        o.stop(t + dur + 0.05);
      }
    }
  }
  function pluck(t, m, vol) {
    voice('triangle', hz(m), t, 0.35, vol);
    voice('sine', hz(m) * 2, t, 0.18, vol * 0.35);
  }

  // ——— Fichiers du dossier musique/ ———
  async function listFiles() {
    try {
      const r = await fetch('musique/list', { cache: 'no-store' });
      if (!r.ok) return [];
      const list = await r.json();
      return Array.isArray(list) ? list.filter((x) => typeof x === 'string').sort(() => Math.random() - 0.5) : [];
    } catch { return []; }
  }
  function playFile() {
    if (!el) {
      el = new Audio();
      el.addEventListener('ended', () => { fileIdx = (fileIdx + 1) % files.length; playFile(); });
      el.addEventListener('error', () => { fileIdx = (fileIdx + 1) % files.length; setTimeout(playFile, 500); });
      try { audio.ctx.createMediaElementSource(el).connect(audio.musicBus); } catch { /* lecture directe */ }
    }
    el.src = files[fileIdx];
    el.play().catch(() => {});
    state = `Mes fichiers (${files.length}) : ${decodeURIComponent(files[fileIdx].split('/').pop())}`;
  }
  function stopFiles() { if (el) { el.pause(); el.removeAttribute('src'); } }

  return {
    start,
    get state() { return state; },
    setMood(m) { if (m !== mood) { mood = m; apply(); } },
    setVolume(v) { cfg.music.volume = v; apply(); },
    async refreshFiles() { files = await listFiles(); fileIdx = 0; return files.length; },
  };
}

function makeMotif(seed) {
  let x = seed * 9301 + 49297;
  const rnd = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
  const rhythm = RHYTHMS[seed % RHYTHMS.length];
  let note = 2;
  return rhythm.map((on) => {
    if (!on) return -1;
    note = Math.max(0, Math.min(5, note + Math.round((rnd() - 0.5) * 4)));
    return note;
  });
}
