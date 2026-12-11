// Règles d'ESQUIVE : chaque commentaire devient une boule de neige lancée sur la tête de l'hôte.
// L'hôte esquive avec sa vraie tête (caméra). Survivre à la manche = série +1. Prendre 5 boules = enseveli.
import { W, H, SAFE } from './config.js';
import { displayName } from './normalize.js';

const BALLS = {
  snow: { k: 0.24, dmg: 1, speed: 1, color: '#ffffff', label: 'Boule' },
  ice: { k: 0.2, dmg: 1, speed: 0.6, color: '#8fe3ff', label: 'Boule glacée' },
  giant: { k: 0.5, dmg: 2, speed: 1.15, color: '#ffffff', label: 'Boule géante' },
  gold: { k: 0.3, dmg: 1, speed: 1, color: '#ffd34d', label: 'Boule dorée' },
  wall: { k: 0.2, dmg: 2, speed: 1.35, color: '#e8f6ff', label: 'Avalanche' },
};

export function createGame(cfg, tracker, audio) {
  const s = {
    phase: 'idle', t: 0, clock: 0,
    paused: null, // { reason, from }
    round: 0, hp: cfg.round.hp, timeLeft: cfg.round.duration, playClock: 0,
    streak: 0, best: 0, survivedRounds: 0, koRounds: 0, dodges: 0, hitsTaken: 0,
    queue: [], priority: [], balls: [], splats: [], texts: [], feed: [], banners: [],
    shield: { likes: 0, until: -1 }, blizzard: { until: -1, owner: null, next: 0 },
    players: new Map(), cooldown: new Map(), finisher: null,
    spawnIn: 0, shake: 0, flash: 0, present: 0, lastWhoosh: 0, groups: new Map(),
    totals: { comments: 0, likes: 0, gifts: 0, coins: 0 },
  };
  loadBoard(s);

  const name = (u) => displayName(u, cfg.names);
  const player = (u) => {
    let p = s.players.get(u.id);
    if (!p) { p = { id: u.id, name: name(u), hits: 0, finals: 0, throws: 0 }; s.players.set(u.id, p); }
    p.name = name(u);
    return p;
  };
  const difficulty = () => Math.min(cfg.difficulty.max, 1 + s.streak * cfg.difficulty.perStreak);
  const shieldOn = () => s.clock < s.shield.until;

  function feed(text, color = '#ffffff') {
    s.feed.unshift({ text, color, age: 0 });
    s.feed.length = Math.min(s.feed.length, 5);
  }
  function banner(title, sub, color) {
    if (s.banners.length < 4) s.banners.push({ title, sub, color, age: 0, life: 2.6 });
  }
  function float(x, y, text, color, size = 44) {
    s.texts.push({ x, y, text, color, size, age: 0, life: 1.1 });
  }
  function enqueue(item, urgent) {
    item.at = s.playClock;
    const q = urgent ? s.priority : s.queue;
    q.push(item);
    const max = urgent ? cfg.throw.queueMax * 2 : cfg.throw.queueMax;
    if (q.length > max) q.splice(0, q.length - max);
  }

  // ——— Entrées venant du LIVE ———
  function ingest(ev) {
    const now = performance.now() / 1000;
    const u = ev.user;
    switch (ev.kind) {
      case 'chat': {
        s.totals.comments++;
        if (now - (s.cooldown.get(u.id) || -9) < cfg.throw.perUserCooldown) return;
        s.cooldown.set(u.id, now);
        if (s.cooldown.size > 5000) s.cooldown.clear();
        player(u).throws++;
        enqueue({ type: 'snow', user: u }, false);
        return;
      }
      case 'like': {
        s.totals.likes += ev.likes;
        if (shieldOn()) return;
        s.shield.likes += ev.likes;
        if (s.shield.likes >= cfg.shield.likesNeeded) {
          s.shield.likes = 0;
          s.shield.until = s.clock + cfg.shield.duration;
          banner('BOUCLIER !', 'Merci les likes', '#4fd8ff');
          feed(`Les likes protègent l'hôte ${cfg.shield.duration} s`, '#4fd8ff');
          audio.shield();
        }
        return;
      }
      case 'follow':
        enqueue({ type: 'gold', user: u }, true);
        feed(`${name(u)} s'abonne : boule dorée`, '#ffd34d');
        return;
      case 'share':
        for (let i = 0; i < 3; i++) enqueue({ type: 'snow', user: u }, true);
        feed(`${name(u)} partage : rafale de 3`, '#bfe9ff');
        return;
      case 'gift': {
        s.totals.gifts += ev.count;
        s.totals.coins += ev.coins * ev.count;
        const tier = cfg.gifts.find((g) => ev.coins >= g.min) || cfg.gifts[cfg.gifts.length - 1];
        const n = Math.min(ev.count, cfg.giftCap);
        if (tier.type === 'blizzard') {
          s.blizzard.until = Math.min(Math.max(s.blizzard.until, s.clock) + 6 * n, s.clock + 20);
          s.blizzard.owner = u;
          banner('BLIZZARD', `offert par ${name(u)}`, '#ffffff');
          audio.big();
        } else if (tier.type === 'avalanche') {
          for (let i = 0; i < Math.min(n, 4); i++) enqueue({ type: 'wall', user: u }, true);
          banner('AVALANCHE', `${name(u)} · trouve la brèche !`, '#bfe9ff');
          audio.big();
        } else {
          for (let i = 0; i < n; i++) enqueue({ type: tier.type, user: u }, true);
        }
        feed(`${name(u)} · ${ev.giftName}${ev.count > 1 ? ` ×${ev.count}` : ''} → ${tier.label}`, tier.type === 'ice' ? '#8fe3ff' : '#ffd34d');
        return;
      }
    }
  }

  // ——— Lancers ———
  function spawn(item) {
    const head = tracker.head;
    const kind = BALLS[item.type] || BALLS.snow;
    const diff = difficulty();
    if (item.type === 'wall') return spawnWall(item, kind, diff);
    const r = clamp(kind.k * head.w, 26, 170);
    const tx = clamp(head.x + rand(-0.3, 0.3) * head.w, r, W - r);
    const ty = clamp(head.y + rand(-0.25, 0.25) * head.h, SAFE.top + r, H - 320);
    addBall(item, kind, r, tx, ty, cfg.throw.flight * kind.speed / diff, null);
    audio.throw();
  }

  function spawnWall(item, kind, diff) {
    const head = tracker.head;
    const r = clamp(kind.k * head.w, 34, 80);
    const gapW = Math.max(head.w * 1.9, 300);
    const gapX = rand(SAFE.side + gapW / 2, W - SAFE.side - gapW / 2);
    const y = clamp(head.y, SAFE.top + r, H - 320);
    const id = Math.random();
    s.groups.set(id, { hit: false, y, gapX, gapW, r, age: 0, dur: cfg.throw.flight * kind.speed / diff, owner: item.user });
    for (let x = r; x < W; x += r * 1.75) {
      if (Math.abs(x - gapX) < gapW / 2) continue;
      addBall(item, kind, r, x, y, cfg.throw.flight * kind.speed / diff, id);
    }
  }

  function addBall(item, kind, r, tx, ty, dur, group) {
    const side = Math.random();
    let sx, sy;
    if (side < 0.5) { sx = rand(-100, W + 100); sy = H + 140; }
    else if (side < 0.75) { sx = -140; sy = rand(H * 0.55, H); }
    else { sx = W + 140; sy = rand(H * 0.55, H); }
    const cx = (sx + tx) / 2 + rand(-120, 120);
    const cy = Math.min(sy, ty) - rand(220, 480);
    s.balls.push({
      type: item.type, user: item.user, name: name(item.user), color: kind.color, dmg: kind.dmg,
      sx, sy, cx, cy, tx, ty, r, dur, t: 0, done: false, out: null, group, spin: rand(0, 6.28),
    });
  }

  function resolve(b) {
    const head = tracker.head;
    b.done = true;
    const rx = head.w / 2 + b.r * 0.45;
    const ry = head.h / 2 + b.r * 0.45;
    const dx = (b.tx - head.x) / rx;
    const dy = (b.ty - head.y) / ry;
    const touching = dx * dx + dy * dy <= 1;
    const grp = b.group ? s.groups.get(b.group) : null;
    // direction de sortie : la boule continue sa course derrière l'hôte
    const vx = b.tx - b.cx;
    const vy = b.ty - b.cy;
    const len = Math.hypot(vx, vy) || 1;

    if (!touching || s.phase !== 'play') {
      b.out = { vx: (vx / len) * 900, vy: (vy / len) * 900, age: 0, hit: false };
      if (!grp) {
        s.dodges++;
        if (s.phase === 'play' && Math.random() < 0.6) float(b.tx, b.ty - b.r - 20, 'ESQUIVÉ', '#bfe9ff', 40);
        if (s.clock - s.lastWhoosh > 0.15) { audio.whoosh(); s.lastWhoosh = s.clock; }
      }
      return;
    }
    if (shieldOn()) {
      b.out = { vx: -(vx / len) * 700, vy: -(vy / len) * 700, age: 0, hit: false };
      float(b.tx, b.ty - b.r, 'BLOQUÉ', '#4fd8ff', 42);
      audio.block();
      return;
    }
    b.out = { vx: 0, vy: 0, age: 0, hit: true };
    if (grp) {
      if (grp.hit) return;
      grp.hit = true;
    }
    hit(b);
  }

  function hit(b) {
    const head = tracker.head;
    const p = player(b.user);
    p.hits++;
    s.hp = Math.max(0, s.hp - b.dmg);
    s.hitsTaken++;
    s.shake = Math.min(1, s.shake + 0.5 + b.dmg * 0.2);
    s.flash = 1;
    for (let i = 0; i < (b.dmg > 1 ? 3 : 1); i++) {
      s.splats.push({
        ox: (b.tx - head.x) / head.w + rand(-0.12, 0.12) * i, oy: (b.ty - head.y) / head.h + rand(-0.1, 0.1) * i,
        r: b.r * rand(0.9, 1.25), age: 0, life: 3.2, seed: Math.random() * 1000,
      });
    }
    if (s.splats.length > 14) s.splats.splice(0, s.splats.length - 14);
    float(b.tx, b.ty - b.r - 30, `${p.name} +${b.dmg}`, '#ff5470', 46);
    audio.splat();
    if (s.hp <= 0) {
      p.finals++;
      s.finisher = p.name;
      feed(`Coup de grâce : ${p.name}`, '#ff5470');
      go('ko');
    }
  }

  // ——— Déroulé des manches ———
  function go(phase) {
    s.phase = phase;
    s.t = 0;
    if (phase === 'countdown') { s.balls = []; s.groups.clear(); }
    if (phase === 'play') {
      s.round++;
      s.hp = cfg.round.hp;
      s.timeLeft = cfg.round.duration;
      s.splats = [];
      s.finisher = null;
      s.spawnIn = 0.4;
    }
    if (phase === 'ko') { s.streak = 0; s.koRounds++; s.shake = 1; audio.ko(); }
    if (phase === 'survived') {
      s.streak++;
      s.survivedRounds++;
      s.best = Math.max(s.best, s.streak);
      audio.win();
    }
    if (phase === 'board') saveBoard(s);
  }

  function pause(reason) {
    if (s.paused) return;
    s.paused = { reason, from: s.phase };
    s.balls = s.balls.filter((b) => b.done);
    s.groups.clear();
  }
  function resume() {
    if (!s.paused) return;
    const from = s.paused.from;
    s.paused = null;
    if (from === 'play') s.spawnIn = 1.2;
  }

  function update(dt, now) {
    s.present = tracker.absentFor(now);
    const limit = tracker.mode === 'camera' ? cfg.absence.pauseAfter : cfg.absence.pointerPauseAfter;
    if (s.paused) {
      if (s.paused.reason === 'absent' && s.present < 0.25) {
        s.paused.back = (s.paused.back || 0) + dt;
        if (s.paused.back >= cfg.absence.resumeAfter) resume();
      } else if (s.paused.reason === 'absent') s.paused.back = 0;
      decay(dt);
      return;
    }
    if (s.phase !== 'idle' && s.present > limit) { pause('absent'); return; }

    s.clock += dt;
    s.t += dt;
    switch (s.phase) {
      case 'idle':
        if (cfg.round.autoStart && s.present < 0.5 && s.t > 2.5) go('countdown');
        break;
      case 'countdown': {
        const before = Math.ceil(cfg.round.countdown - (s.t - dt));
        const after = Math.ceil(cfg.round.countdown - s.t);
        if (after !== before && after >= 0) audio.beep(after === 0);
        if (s.t >= cfg.round.countdown) go('play');
        break;
      }
      case 'play':
        s.playClock += dt;
        s.timeLeft -= dt;
        throwing(dt);
        if (s.timeLeft <= 0 && s.phase === 'play') { s.timeLeft = 0; go('survived'); }
        break;
      case 'ko':
      case 'survived':
        if (s.t >= cfg.round.endScreen) go('board');
        break;
      case 'board':
        if (s.t >= cfg.round.board) go('countdown');
        break;
    }
    flight(dt);
    decay(dt);
  }

  function throwing(dt) {
    const diff = difficulty();
    const flying = s.balls.reduce((n, b) => n + (b.done ? 0 : 1), 0);
    const waiting = s.queue.length + s.priority.length;
    const room = Math.min(cfg.throw.concurrencyMax, cfg.throw.concurrency + s.streak + Math.floor(waiting / 12));
    s.spawnIn -= dt;
    if (s.spawnIn <= 0 && flying < room) {
      // Un commentaire trop ancien n'a plus de sens pour son auteur : on l'oublie.
      while (s.queue.length && s.playClock - s.queue[0].at > cfg.throw.maxWait) s.queue.shift();
      const urgent = s.priority.length > 0;
      const item = urgent ? s.priority.shift() : s.queue.shift();
      if (item) {
        spawn(item);
        s.spawnIn = (cfg.throw.gap / diff) * (urgent ? 0.6 : 1) * (waiting > 30 ? 0.7 : 1);
      }
    }
    if (s.clock < s.blizzard.until) {
      s.blizzard.next -= dt;
      if (s.blizzard.next <= 0) {
        spawn({ type: 'ice', user: s.blizzard.owner });
        s.blizzard.next = 0.33 / diff;
      }
    }
  }

  function flight(dt) {
    for (const b of s.balls) {
      if (!b.done) {
        b.t += dt / b.dur;
        b.spin += dt * 6;
        if (b.t >= 1) { b.t = 1; resolve(b); }
      } else if (b.out) {
        b.out.age += dt;
      }
    }
    s.balls = s.balls.filter((b) => !b.out || b.out.age < (b.out.hit ? 0.12 : 0.45));
    for (const [id, g] of s.groups) {
      g.age += dt;
      if (g.age > g.dur + 0.6) s.groups.delete(id);
    }
  }

  function decay(dt) {
    s.shake = Math.max(0, s.shake - dt * 2.5);
    s.flash = Math.max(0, s.flash - dt * 3);
    for (const x of s.splats) x.age += dt;
    s.splats = s.splats.filter((x) => x.age < x.life);
    for (const x of s.texts) { x.age += dt; x.y -= dt * 70; }
    s.texts = s.texts.filter((x) => x.age < x.life);
    for (const x of s.feed) x.age += dt;
    s.feed = s.feed.filter((x) => x.age < 9);
    if (s.banners.length) {
      s.banners[0].age += dt;
      if (s.banners[0].age > s.banners[0].life) s.banners.shift();
    }
  }

  // ——— Commandes de l'hôte ———
  const api = {
    s,
    BALLS,
    ingest,
    update,
    shieldOn,
    difficulty,
    leaders(n) {
      return [...s.players.values()].filter((p) => p.hits > 0).sort((a, b) => b.hits - a.hits || b.finals - a.finals).slice(0, n);
    },
    toggle() {
      if (s.paused) resume();
      else if (s.phase === 'idle') go('countdown');
      else pause('manual');
    },
    next() {
      if (s.paused) resume();
      if (s.phase === 'play') go('board');
      else go('countdown');
    },
    reset() {
      s.players.clear();
      s.streak = 0;
      s.best = 0;
      s.round = 0;
      s.survivedRounds = 0;
      s.koRounds = 0;
      s.queue = [];
      s.priority = [];
      saveBoard(s);
      go('idle');
    },
  };
  return api;
}

// Le classement du jour survit à un rechargement de la page.
function boardKey() {
  const d = new Date();
  return `esquive.board.${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
function saveBoard(s) {
  try {
    const top = [...s.players.values()].filter((p) => p.hits > 0).sort((a, b) => b.hits - a.hits).slice(0, 200);
    localStorage.setItem(boardKey(), JSON.stringify({ best: s.best, players: top }));
  } catch { /* ignoré */ }
}
function loadBoard(s) {
  try {
    const saved = JSON.parse(localStorage.getItem(boardKey()) || 'null');
    if (!saved) return;
    s.best = Number(saved.best) || 0;
    for (const p of saved.players || []) {
      if (p && typeof p.id === 'string') s.players.set(p.id, { id: p.id, name: String(p.name || ''), hits: +p.hits || 0, finals: +p.finals || 0, throws: +p.throws || 0 });
    }
  } catch { /* ignoré */ }
}

function rand(a, b) { return a + Math.random() * (b - a); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
