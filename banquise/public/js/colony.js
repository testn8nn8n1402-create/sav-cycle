// Règles de LA BANQUISE.
// Chaque spectateur qui entre dans le LIVE devient un pingouin. Taper l'écran (liker) le réchauffe,
// et réchauffe aussi ses voisins. La nuit polaire fait geler ceux qui ont froid ; les voisins peuvent les dégeler.
import { FLOE } from './config.js';
import { displayName } from './normalize.js';

const GOLD = '#ffd34d';
const ICE = '#bfe9ff';
const RED = '#ff5470';
const WARM = '#ffb35c';

export function createColony(cfg, sfx, store) {
  const s = {
    phase: 'day', t: 0, clock: 0, night: 0, nightStart: 0,
    penguins: new Map(), beach: new Map(), // plage : id → dernière activité, pour ceux qui attendent une place
    feed: [], banners: [], texts: [], sparks: [],
    fires: [], aurora: 0, auroraOwner: null,
    crack: null, crackAt: -1,
    results: null, record: 0,
    totals: { joins: 0, likes: 0, saves: 0, gifts: 0 },
    heroes: new Map(), nightSaves: new Map(),
    size: 40, lastJoinFeed: -9, joinBacklog: 0, lastFreezeSound: -9,
    // Rythme de likes mesuré (likes/s, moyenne glissante) et force du vent : la difficulté s'adapte au LIVE.
    likeRate: 0, likeAcc: 0, wind: 1.1, shareFireUntil: 0, lastTidy: 0, topHeroes: [], heroesDirty: false,
  };
  const grid = new Map();
  let cell = 120;

  const name = (u) => displayName(u, cfg.names);
  const feed = (text, color = '#ffffff') => { s.feed.unshift({ text, color, age: 0 }); s.feed.length = Math.min(s.feed.length, 5); };
  const banner = (title, sub, color, life = 2.8) => { if (s.banners.length < 4) s.banners.push({ title, sub, color, age: 0, life }); };
  const float = (x, y, text, color, size = 34) => { if (s.texts.length < 40) s.texts.push({ x, y, text, color, size, age: 0, life: 1.2 }); };

  // ——— Géométrie de la banquise ———
  const norm = (x, y) => [(x - FLOE.cx) / FLOE.rx, (y - FLOE.cy) / FLOE.ry];
  function randomIn(k) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * k;
    return { x: FLOE.cx + Math.cos(a) * FLOE.rx * r, y: FLOE.cy + Math.sin(a) * FLOE.ry * r };
  }
  function keepInside(p, k) {
    const [nx, ny] = norm(p.x, p.y);
    const d = Math.hypot(nx, ny);
    if (d > k) { p.x = FLOE.cx + (nx / d) * k * FLOE.rx; p.y = FLOE.cy + (ny / d) * k * FLOE.ry; }
  }
  const crackSide = (p, c) => { const [nx, ny] = norm(p.x, p.y); return nx * Math.cos(c.angle) + ny * Math.sin(c.angle); };

  // ——— Voisinage (grille spatiale) ———
  function buildGrid() {
    grid.clear();
    cell = s.size * 3;
    for (const p of s.penguins.values()) {
      if (p.lost || p.landing > 0) continue;
      const k = key(p.x, p.y);
      let bucket = grid.get(k);
      if (!bucket) grid.set(k, (bucket = []));
      bucket.push(p);
    }
  }
  function key(x, y) { return Math.max(0, Math.floor(x / cell)) * 4096 + Math.max(0, Math.floor(y / cell)); }
  function near(p, radius, fn) {
    const r2 = radius * radius;
    const cx = Math.floor(p.x / cell);
    const cy = Math.floor(p.y / cell);
    const span = Math.ceil(radius / cell);
    for (let i = cx - span; i <= cx + span; i++) {
      for (let j = cy - span; j <= cy + span; j++) {
        const bucket = grid.get(Math.max(0, i) * 4096 + Math.max(0, j));
        if (!bucket || i < 0 || j < 0) continue;
        for (const q of bucket) {
          if (q === p) continue;
          const dx = q.x - p.x;
          const dy = q.y - p.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < r2) fn(q, dx, dy, d2);
        }
      }
    }
  }
  function nearest(p, radius, n) {
    const out = [];
    near(p, radius, (q, dx, dy, d2) => out.push([d2, q]));
    return out.sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]);
  }

  // ——— Arrivées ———
  function ensure(user) {
    let p = s.penguins.get(user.id);
    if (p) {
      p.name = name(user);
      if (user.avatar && p.avatar !== user.avatar) { p.avatar = user.avatar; p.face = null; }
      return p;
    }
    if (s.penguins.size >= cfg.colony.max && !evict()) { s.beach.set(user.id, s.clock); return null; }
    s.beach.delete(user.id);
    const rec = store.visit(user.id);
    const a = Math.random() * Math.PI * 2;
    const land = randomIn(0.75);
    p = {
      id: user.id, name: name(user), avatar: user.avatar || '', face: null, hue: hash(user.id) % 360,
      x: FLOE.cx + Math.cos(a) * FLOE.rx * 1.18, y: FLOE.cy + Math.sin(a) * FLOE.ry * 1.18,
      vx: 0, vy: 0, tx: land.x, ty: land.y, nextWander: s.clock + 2 + Math.random() * 4,
      landing: 0.7, from: null, to: land,
      heat: cfg.heat.start, frozen: false, thaw: 0, lost: false, frozenNights: 0,
      active: s.clock, joined: s.clock, taps: 0, flap: 0, hop: 0, squawk: 0, tagUntil: s.clock + 4,
      scarf: Boolean(rec.scarf), nights: rec.nights || 0, best: rec.best || 0, saves: rec.saves || 0, days: rec.days || 1, streak: 0,
    };
    p.from = { x: p.x, y: p.y };
    s.penguins.set(p.id, p);
    s.totals.joins++;
    if (s.clock - s.lastJoinFeed > 1.4) {
      feed(s.joinBacklog ? `${p.name} et ${s.joinBacklog} autres arrivent` : `${p.name} rejoint la banquise`, ICE);
      s.lastJoinFeed = s.clock;
      s.joinBacklog = 0;
      sfx.join();
    } else s.joinBacklog++;
    return p;
  }

  function evict() {
    let pick = null;
    for (const p of s.penguins.values()) {
      if (!(p.frozen || p.lost) && s.clock - p.active < 120) continue;
      if (!pick || p.active < pick.active) pick = p;
    }
    if (pick) s.penguins.delete(pick.id);
    return Boolean(pick);
  }

  // ——— Chaleur ———
  function tap(p, n) {
    p.active = s.clock;
    p.taps += n;
    p.flap = 0.6;
    p.hop = 0.4;
    p.tagUntil = s.clock + 3;
    if (s.crack?.state === 'open') s.crack.got += n;
    if (p.lost) return;
    spark(p, Math.min(4, 1 + (n >> 2)));
    if (p.frozen) {
      p.thaw += n * cfg.heat.selfThaw;
      if (p.thaw >= cfg.heat.thawNeed) unfreeze(p, null);
      return;
    }
    const gain = n * cfg.heat.perLike;
    const used = Math.min(gain, 100 - p.heat);
    p.heat += used;
    warmAround(p, n * cfg.heat.neighbor, (gain - used) * 0.8, p);
  }

  /** Donne `each` à chaque voisin proche, plus une part du surplus. Dégeler un voisin crédite `credit`. */
  function warmAround(p, each, surplus, credit, capped = true) {
    const list = nearest(p, s.size * 3.2, cfg.heat.neighbors);
    if (!list.length) return;
    const give = each + surplus / list.length;
    for (const q of list) {
      if (q.lost) continue;
      if (q.frozen) {
        q.thaw += give * 1.5;
        if (q.thaw >= cfg.heat.thawNeed) unfreeze(q, credit);
      } else {
        // Les voisins réchauffent un peu, jamais assez pour remplacer ses propres taps.
        const got = capped ? Math.min(give, q.spill) : give;
        if (capped) q.spill -= got;
        q.heat = Math.min(100, q.heat + got);
      }
    }
  }

  function freeze(p) {
    p.frozen = true;
    p.heat = 0;
    p.thaw = 0;
    p.vx = 0;
    p.vy = 0;
    float(p.x, p.y - s.size * 1.6, 'GELÉ', ICE, 30);
    if (s.clock - s.lastFreezeSound > 0.3) { sfx.freeze(); s.lastFreezeSound = s.clock; }
  }

  function unfreeze(p, savior) {
    p.frozen = false;
    p.thaw = 0;
    p.heat = cfg.heat.revive;
    p.tagUntil = s.clock + 3;
    spark(p, 6);
    if (savior && savior !== p) {
      savior.saves++;
      savior.tagUntil = s.clock + 3;
      store.put(savior.id, { saves: savior.saves });
      s.totals.saves++;
      s.heroes.set(savior.id, (s.heroes.get(savior.id) || 0) + 1);
      s.heroesDirty = true;
      s.nightSaves.set(savior.id, (s.nightSaves.get(savior.id) || 0) + 1);
      // Un même héros qui enchaîne les sauvetages tient sur une seule ligne.
      const top = s.feed[0];
      if (top?.saver === savior.id && top.age < 4) {
        top.n++;
        top.age = 0;
        top.text = `${savior.name} a sauvé ${top.first} et ${top.n - 1} autre${top.n > 2 ? 's' : ''}`;
      } else {
        feed(`${savior.name} a sauvé ${p.name}`, GOLD);
        Object.assign(s.feed[0], { saver: savior.id, first: p.name, n: 1 });
      }
      float(p.x, p.y - s.size * 1.8, 'SAUVÉ', GOLD, 36);
      sfx.save();
    } else float(p.x, p.y - s.size * 1.6, 'DÉGELÉ', WARM, 30);
  }

  function spark(p, n) {
    for (let i = 0; i < n && s.sparks.length < 300; i++) {
      s.sparks.push({ x: p.x + (Math.random() - 0.5) * s.size, y: p.y - s.size * 0.6, vx: (Math.random() - 0.5) * 60, vy: -60 - Math.random() * 80, age: 0, life: 0.9 });
    }
  }

  // ——— Événements du LIVE ———
  function ingest(ev) {
    if (ev.kind === 'like') { s.totals.likes += ev.likes; s.likeAcc += ev.likes; }
    const p = ensure(ev.user);
    if (!p) return;
    switch (ev.kind) {
      case 'join':
        return;
      case 'chat':
        p.active = s.clock;
        p.squawk = 1.2;
        p.tagUntil = s.clock + 2.5;
        if (!p.frozen && !p.lost) p.heat = Math.min(100, p.heat + cfg.heat.comment);
        return;
      case 'like':
        return tap(p, Math.max(1, Math.min(50, ev.likes | 0)));
      case 'follow':
        p.active = s.clock;
        if (!p.scarf) {
          p.scarf = true;
          store.put(p.id, { scarf: true });
          feed(`${p.name} s'abonne : écharpe pour son pingouin`, GOLD);
        }
        if (!p.frozen && !p.lost) p.heat = Math.min(100, p.heat + 20);
        return;
      case 'share':
        p.active = s.clock;
        // Un seul feu de partage à la fois : sinon une vague de partages supprimerait la nuit.
        if (s.clock >= s.shareFireUntil && !p.frozen) {
          addFire(p, 12, 4);
          s.shareFireUntil = s.clock + 12;
          feed(`${p.name} partage : feu de camp`, WARM);
        } else if (!p.frozen && !p.lost) p.heat = Math.min(100, p.heat + 30);
        return;
      case 'gift': {
        s.totals.gifts += ev.count;
        p.active = s.clock;
        const tier = cfg.gifts.find((g) => ev.coins >= g.min) || cfg.gifts[cfg.gifts.length - 1];
        const n = Math.min(10, ev.count);
        if (tier.type === 'aurora') {
          s.aurora = Math.min(30, s.aurora + 15 * n);
          s.auroraOwner = p;
          banner('AURORE BORÉALE', `offerte par ${p.name}`, '#7dffb2', 3.2);
          sfx.big();
        } else if (tier.type === 'fire') {
          addFire(p, 25 * n);
          banner('FEU DE CAMP', `allumé par ${p.name}`, WARM);
          sfx.big();
        } else {
          if (p.frozen) unfreeze(p, null);
          else p.heat = Math.min(100, p.heat + 25 * n);
          warmAround(p, 15 * n, 0, p, false);
          spark(p, 8);
        }
        feed(`${p.name} · ${ev.giftName}${ev.count > 1 ? ` ×${ev.count}` : ''} → ${tier.label}`, GOLD);
        return;
      }
      default:
    }
  }

  function addFire(p, secs, power = 9) {
    if (p.lost) return;
    const f = s.fires.find((x) => Math.hypot(x.x - p.x, x.y - p.y) < s.size * 3);
    if (f) { f.until = Math.min(s.clock + 60, f.until + secs); f.power = Math.max(f.power, power); return; }
    if (s.fires.length < 6) s.fires.push({ x: p.x, y: p.y, until: s.clock + secs, owner: p, power });
  }

  // ——— Jour et nuit ———
  function startNight() {
    s.phase = 'night';
    s.t = 0;
    s.night++;
    s.nightStart = s.clock;
    s.nightSaves.clear();
    s.results = null;
    s.crackAt = Math.random() < cfg.cycle.crack ? cfg.cycle.night * (0.3 + Math.random() * 0.3) : -1;
    s.wind = Math.max(0.7, Math.min(3, s.wind * 0.9));
    banner(`NUIT ${s.night}`, 'Tapez l’écran pour garder votre pingouin au chaud', ICE, 3.2);
    sfx.night();
  }

  function endNight() {
    let survived = 0;
    let total = 0;
    const gone = [];
    for (const p of s.penguins.values()) {
      if (p.landing > 0) continue;
      total++;
      if (!p.frozen && !p.lost) {
        survived++;
        p.nights++;
        p.streak++;
        p.best = Math.max(p.best, p.streak);
        p.frozenNights = 0;
        store.put(p.id, { nights: p.nights, best: p.best });
      } else {
        p.streak = 0;
        p.frozenNights = p.active < s.nightStart ? p.frozenNights + 1 : 0;
        if (p.frozenNights >= cfg.colony.leaveAfter) gone.push(p.id);
      }
      if (p.lost) {
        const a = Math.random() * Math.PI * 2;
        p.from = { x: FLOE.cx + Math.cos(a) * FLOE.rx * 1.18, y: FLOE.cy + Math.sin(a) * FLOE.ry * 1.18 };
        p.to = randomIn(0.75);
        p.x = p.from.x;
        p.y = p.from.y;
        p.landing = 0.7;
      }
      p.frozen = false;
      p.lost = false;
      p.thaw = 0;
      p.heat = Math.max(p.heat, 50);
    }
    for (const id of gone) s.penguins.delete(id);
    const present = [...s.penguins.values()];
    const byNight = [...s.nightSaves.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([id, n]) => ({ name: s.penguins.get(id)?.name || '…', n }));
    s.results = {
      night: s.night, survived, total, left: gone.length,
      heroes: byNight,
      legends: present.filter((p) => p.nights > 0).sort((a, b) => b.nights - a.nights).slice(0, 3).map((p) => ({ name: p.name, n: p.nights })),
      flames: present.filter((p) => p.days > 1).sort((a, b) => b.days - a.days).slice(0, 3).map((p) => ({ name: p.name, n: p.days })),
    };
    s.record = Math.max(s.record, survived);
    s.crack = null;
    s.fires = [];
    store.flush();
    sfx.dawn();
  }

  function startDay() {
    s.phase = 'day';
    s.t = 0;
  }

  // ——— Fissure ———
  function maybeCrack() {
    if (s.phase !== 'night' || s.crack || s.crackAt < 0 || s.t < s.crackAt) return;
    s.crackAt = -1;
    const all = [...s.penguins.values()].filter((p) => !p.lost && p.landing <= 0);
    if (all.length < 3) return;
    // La nuit, la colonie se serre au centre : on place la fissure de façon à couper ~20 % du groupe.
    const lo = all.length >= 10 ? 3 : 1;
    const hi = Math.max(1, Math.floor(all.length * 0.45));
    const cut = Math.max(lo, Math.min(hi, Math.round(all.length * 0.2)));
    for (let i = 0; i < 10; i++) {
      const angle = Math.random() * Math.PI * 2;
      const side = all.map((p) => crackSide(p, { angle })).sort((a, b) => b - a);
      const c = { angle, d: Math.max(0.15, Math.min(0.85, side[cut - 1] - 0.01)) };
      const members = all.filter((p) => crackSide(p, c) > c.d);
      if (members.length < lo || members.length > hi) continue;
      const k = cfg.crack;
      // Objectif calé sur le rythme réel du LIVE : il faut taper un peu plus que d'habitude.
      const floor = k.base + members.length * k.perPenguin;
      s.crack = {
        ...c, state: 'open', got: 0, age: 0, drift: 0,
        need: Math.round(Math.min(k.max, Math.max(floor, s.likeRate * k.window * k.effort))),
        until: s.clock + k.window, members: new Set(members.map((p) => p.id)),
      };
      banner('FISSURE !', `Tapez l’écran pour retenir ${members.length} pingouins`, RED, 3);
      sfx.crack();
      return;
    }
  }

  function crackStep(dt) {
    const c = s.crack;
    if (!c) return;
    c.age += dt;
    if (c.state === 'open') {
      if (c.got >= c.need) {
        c.state = 'saved';
        c.age = 0;
        banner('BLOC SAUVÉ !', 'Merci à tous ceux qui ont tapé', GOLD);
        sfx.win();
      } else if (s.clock >= c.until) {
        c.state = 'lost';
        c.age = 0;
        let n = 0;
        for (const id of c.members) {
          const p = s.penguins.get(id);
          if (p && crackSide(p, c) > c.d) { p.lost = true; n++; }
        }
        banner('BLOC PERDU', `${n} pingouins partent à la dérive jusqu’à l’aube`, RED);
        sfx.lost();
      }
    } else if (c.state === 'saved' && c.age > 1.5) s.crack = null;
    else if (c.state === 'lost') {
      const step = 38 * dt;
      c.drift += step;
      const dx = Math.cos(c.angle) * step;
      const dy = Math.sin(c.angle) * step;
      for (const p of s.penguins.values()) if (p.lost) { p.x += dx; p.y += dy; }
    }
  }

  // ——— Mouvement ———
  function move(dt) {
    const night = s.phase === 'night';
    const speed = night ? 55 : 40;
    const sep = s.size * 2.05;
    const c = s.crack;
    for (const p of s.penguins.values()) {
      p.flap = Math.max(0, p.flap - dt);
      p.hop = Math.max(0, p.hop - dt);
      p.squawk = Math.max(0, p.squawk - dt);
      if (p.landing > 0) {
        p.landing = Math.max(0, p.landing - dt);
        const k = 1 - p.landing / 0.7;
        p.x = p.from.x + (p.to.x - p.from.x) * k;
        p.y = p.from.y + (p.to.y - p.from.y) * k;
        continue;
      }
      if (p.frozen || p.lost) continue;
      if (c && c.state === 'open' && c.members.has(p.id)) { p.vx *= 0.8; p.vy *= 0.8; continue; }
      if (night) { p.tx = FLOE.cx; p.ty = FLOE.cy; }
      else if (s.clock > p.nextWander) {
        const t = randomIn(0.82);
        p.tx = t.x;
        p.ty = t.y;
        p.nextWander = s.clock + 3 + Math.random() * 5;
      }
      const ax = p.tx - p.x;
      const ay = p.ty - p.y;
      const dist = Math.hypot(ax, ay) || 1;
      const want = Math.min(speed, dist * 1.5);
      let vx = (ax / dist) * want;
      let vy = (ay / dist) * want;
      near(p, sep, (q, dx, dy, d2) => {
        const d = Math.sqrt(d2) || 0.01;
        const push = ((sep - d) / sep) * 380;
        vx -= (dx / d) * push;
        vy -= (dy / d) * push;
      });
      const k = Math.min(1, dt * 4);
      p.vx += (vx - p.vx) * k;
      p.vy += (vy - p.vy) * k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      keepInside(p, 0.93);
      if (c && c.state === 'open' && !c.members.has(p.id)) {
        const over = crackSide(p, c) - (c.d - 0.05);
        if (over > 0) { p.x -= Math.cos(c.angle) * over * FLOE.rx; p.y -= Math.sin(c.angle) * over * FLOE.ry; }
      }
    }
  }

  function heatStep(dt) {
    const night = s.phase === 'night';
    const progress = night ? s.t / cfg.cycle.night : 0;
    const huddleR = s.size * 2.5;
    const fireR = s.size * 5;
    for (const p of s.penguins.values()) {
      if (p.lost || p.landing > 0) continue;
      let warm = 0;
      for (const f of s.fires) if (Math.hypot(f.x - p.x, f.y - p.y) < fireR) warm += f.power;
      if (s.aurora > 0) warm += 8;
      if (p.frozen) {
        if (warm > 0) {
          p.thaw += warm * 0.7 * dt;
          if (p.thaw >= cfg.heat.thawNeed) unfreeze(p, s.aurora > 0 ? s.auroraOwner : s.fires[0]?.owner);
        }
        continue;
      }
      p.spill = Math.min(cfg.heat.spillCap * 2, (p.spill || 0) + cfg.heat.spillCap * dt);
      if (night) {
        let buddies = 0;
        near(p, huddleR, (q) => { if (!q.frozen) buddies++; });
        const shelter = Math.min(cfg.heat.huddleMax, buddies * cfg.heat.huddle);
        p.heat -= cfg.heat.drain * s.wind * (1 + 0.6 * progress) * (1 - shelter) * dt;
      } else p.heat += cfg.heat.dayRegen * dt;
      p.heat = Math.min(100, p.heat + warm * dt);
      if (p.heat <= 0) freeze(p);
    }
  }

  // Le vent se lève si personne ne gèle, et retombe si la colonie gèle trop : ~25 % de gelés en fin de nuit.
  function windStep(dt) {
    if (s.phase !== 'night') return;
    const progress = s.t / cfg.cycle.night;
    if (progress < 0.15) return;
    let alive = 0;
    let frozen = 0;
    for (const p of s.penguins.values()) {
      if (p.lost || p.landing > 0) continue;
      alive++;
      if (p.frozen) frozen++;
    }
    if (alive < 3) return;
    const ratio = frozen / alive;
    const target = cfg.heat.target * (progress - 0.15) / 0.85;
    const gap = target - ratio;
    // Monte doucement, redescend vite : mieux vaut une nuit un peu trop douce qu'une colonie entière gelée.
    s.wind = Math.max(0.5, Math.min(3, s.wind + (gap > 0 ? 1 : 2.5) * gap * dt));
  }

  // Ménage d'un LIVE de plusieurs heures : la plage oublie ceux partis depuis 3 min, le classement garde les meilleurs.
  function tidy() {
    s.lastTidy = s.clock;
    for (const [id, seen] of s.beach) if (s.clock - seen > 180) s.beach.delete(id);
    if (s.heroes.size > 3000) {
      const keep = [...s.heroes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 500);
      s.heroes = new Map(keep);
    }
  }

  function update(dt) {
    s.clock += dt;
    s.t += dt;
    if (dt > 0) {
      s.likeRate += (s.likeAcc / dt - s.likeRate) * Math.min(1, dt / 15);
      s.likeAcc = 0;
    }
    if (s.phase === 'day' && s.t >= cfg.cycle.day) startNight();
    else if (s.phase === 'night' && s.t >= cfg.cycle.night) { endNight(); startDay(); }
    const n = Math.max(1, s.penguins.size);
    s.size = Math.max(16, Math.min(40, Math.sqrt((Math.PI * FLOE.rx * FLOE.ry) / (n * 4.2))));
    buildGrid();
    maybeCrack();
    heatStep(dt);
    windStep(dt);
    move(dt);
    crackStep(dt);
    s.fires = s.fires.filter((f) => f.until > s.clock);
    if (s.clock - s.lastTidy > 1) tidy();
    s.aurora = Math.max(0, s.aurora - dt);
    for (const x of s.texts) { x.age += dt; x.y -= 50 * dt; }
    s.texts = s.texts.filter((x) => x.age < x.life);
    for (const x of s.sparks) { x.age += dt; x.x += x.vx * dt; x.y += x.vy * dt; }
    s.sparks = s.sparks.filter((x) => x.age < x.life);
    for (const x of s.feed) x.age += dt;
    s.feed = s.feed.filter((x) => x.age < 9);
    if (s.banners.length) {
      s.banners[0].age += dt;
      if (s.banners[0].age > s.banners[0].life) s.banners.shift();
    }
  }

  return {
    s,
    ingest,
    update,
    counts() {
      let frozen = 0;
      let lost = 0;
      for (const p of s.penguins.values()) { if (p.lost) lost++; else if (p.frozen) frozen++; }
      return { total: s.penguins.size, frozen, lost, warm: s.penguins.size - frozen - lost, beach: s.beach.size };
    },
    heroes(n) {
      if (s.heroesDirty) {
        s.topHeroes = [...s.heroes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
        s.heroesDirty = false;
      }
      return s.topHeroes.slice(0, n).map(([id, k]) => ({ name: s.penguins.get(id)?.name || '…', n: k }));
    },
    skip() {
      if (s.phase === 'day') startNight();
      else { endNight(); startDay(); }
    },
    clear() {
      s.penguins.clear();
      s.beach.clear();
      s.crack = null;
      s.fires = [];
    },
  };
}

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
