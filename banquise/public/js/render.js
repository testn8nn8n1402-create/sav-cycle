// Dessin de LA BANQUISE : ciel jour/nuit, banquise, pingouins avec la photo des spectateurs, interface du LIVE.
import { W, H, FLOE, SAFE } from './config.js';

const DISPLAY = '"Lilita One", "Arial Black", Impact, sans-serif';
const BODY = '"Nunito", "Segoe UI", system-ui, sans-serif';
const INK = 'rgba(4, 14, 36, 0.9)';
const PANEL = 'rgba(6, 20, 48, 0.82)';
const RED = '#ff5470';
const ICE = '#bfe9ff';
const GOLD = '#ffd34d';
const WARM = '#ffb35c';
const HORIZON = 470;

export function createRenderer(canvas, cfg, colony, opts = {}) {
  const ctx = canvas.getContext('2d');
  const s = colony.s;
  const sky = { day: paintSky(false), night: paintSky(true) };
  const flakes = Array.from({ length: 160 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 1.5 + Math.random() * 4, v: 60 + Math.random() * 160 }));
  let dark = 0;
  let tickAt = 0;
  let tickIdx = 0;

  function draw(now, dt) {
    const night = s.phase === 'night';
    dark += ((night ? 1 : 0) - dark) * Math.min(1, dt * 0.8);
    ctx.drawImage(sky.day, 0, 0);
    if (dark > 0.01) { ctx.globalAlpha = dark; ctx.drawImage(sky.night, 0, 0); ctx.globalAlpha = 1; }
    if (s.aurora > 0) aurora(now);
    waves(now);
    floe(now);
    for (const f of s.fires) fire(f, now);
    const list = [...s.penguins.values()].sort((a, b) => a.y - b.y);
    const tags = [];
    for (const p of list) {
      penguin(p, now);
      if (p.id === opts.youId || s.clock < p.tagUntil) tags.push(p);
    }
    placeTags(tags);
    sparks();
    snow(dt, night ? 0.35 + 0.65 * (s.t / cfg.cycle.night) : 0.25);
    for (const t of s.texts) text(t.text, t.x, t.y, { size: t.size, color: t.color, alpha: 1 - t.age / t.life, stroke: 7 });
    if (s.crack?.state === 'open') crackMeter(now);
    hud(now);
  }

  // ——— Décor ———
  function aurora(now) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, s.aurora / 2) * 0.55;
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = ['#59ffa8', '#7d6bff', '#3fe0ff'][k];
      ctx.beginPath();
      ctx.moveTo(0, 260 + k * 60);
      for (let x = 0; x <= W; x += 30) ctx.lineTo(x, 260 + k * 60 + Math.sin(x / 140 + now / 900 + k) * 50);
      for (let x = W; x >= 0; x -= 30) ctx.lineTo(x, 330 + k * 60 + Math.sin(x / 120 + now / 700 + k) * 40);
      ctx.fill();
    }
    ctx.restore();
  }

  function waves(now) {
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${0.18 - dark * 0.1})`;
    ctx.lineWidth = 3;
    for (let i = 0; i < 16; i++) {
      const y = HORIZON + 40 + i * 90;
      ctx.beginPath();
      for (let x = -20; x <= W + 20; x += 20) ctx.lineTo(x, y + Math.sin(x / 70 + now / 600 + i) * 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  function floe(now) {
    const c = s.crack;
    const lost = c?.state === 'lost';
    const drift = lost ? c.drift : 0;
    const dx = lost ? Math.cos(c.angle) * drift : 0;
    const dy = lost ? Math.sin(c.angle) * drift : 0;
    for (const [part, ox, oy] of lost ? [[1, 0, 0], [2, dx, dy]] : [[0, 0, 0]]) {
      floePart(part, ox, oy + 26, () => '#6f9fca');
      floePart(part, ox, oy, () => {
        const g = ctx.createRadialGradient(0, -0.35, 0.1, 0, 0, 1);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(1, dark > 0.5 ? '#b9d3ee' : '#d9ecff');
        return g;
      });
    }
    if (c && c.state !== 'lost') crackLine(c, now);
  }

  function floePart(part, ox, oy, paint) {
    const c = s.crack;
    ctx.save();
    ctx.translate(FLOE.cx + ox, FLOE.cy + oy);
    ctx.scale(FLOE.rx, FLOE.ry);
    if (part) {
      ctx.rotate(c.angle);
      ctx.beginPath();
      if (part === 1) ctx.rect(-2, -2, 2 + c.d, 4);
      else ctx.rect(c.d, -2, 2, 4);
      ctx.clip();
      ctx.rotate(-c.angle);
    }
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fillStyle = paint();
    ctx.fill();
    ctx.restore();
  }

  function crackLine(c, now) {
    const half = Math.sqrt(Math.max(0, 1 - c.d * c.d));
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const v = -half + (2 * half * i) / 14;
      const jag = i % 14 === 0 ? 0 : Math.sin(i * 12.9898 + c.angle * 7) * 0.025;
      pts.push(toScreen(c, c.d + jag, v));
    }
    ctx.save();
    ctx.lineJoin = 'round';
    if (c.state === 'open') {
      ctx.strokeStyle = `rgba(255, 84, 112, ${0.5 + 0.4 * Math.sin(now / 120)})`;
      ctx.lineWidth = 18;
      stroke(pts);
    }
    ctx.strokeStyle = '#1b3a66';
    ctx.lineWidth = 7;
    stroke(pts);
    ctx.restore();
  }

  function crackMeter(now) {
    const c = s.crack;
    const left = Math.max(0, Math.ceil(c.until - s.clock));
    const p = Math.min(1, c.got / c.need);
    const pulse = 1 + 0.04 * Math.sin(now / 90);
    const w = 600;
    const x = (W - w) / 2;
    const y = SAFE.top + 282;
    ctx.save();
    ctx.translate(W / 2, y + 60);
    ctx.scale(pulse, pulse);
    ctx.translate(-W / 2, -(y + 60));
    panel(x, y, w, 120, 30, 'rgba(70, 8, 28, 0.92)');
    text(`FISSURE · TAPEZ ! ${left} s`, W / 2, y + 50, { size: 42, color: '#ffffff', stroke: 0 });
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.roundRect(x + 28, y + 70, w - 56, 30, 15);
    ctx.fill();
    ctx.fillStyle = p >= 1 ? GOLD : RED;
    ctx.beginPath();
    ctx.roundRect(x + 28, y + 70, Math.max(30, (w - 56) * p), 30, 15);
    ctx.fill();
    text(`${c.got.toLocaleString('fr-FR')} / ${c.need.toLocaleString('fr-FR')} taps · ${c.members.size} pingouins sur le bloc`, W / 2, y + 93, { size: 20, font: BODY, stroke: 0 });
    ctx.restore();
  }

  function fire(f, now) {
    const r = s.size * 5;
    ctx.save();
    const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
    g.addColorStop(0, 'rgba(255, 170, 70, 0.45)');
    g.addColorStop(1, 'rgba(255, 170, 70, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b3b1f';
    ctx.fillRect(f.x - 26, f.y + 4, 52, 12);
    const flick = Math.sin(now / 70) * 4;
    for (const [col, k] of [['#ff7a2f', 1], ['#ffd34d', 0.6]]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(f.x - 20 * k, f.y + 6);
      ctx.quadraticCurveTo(f.x - 18 * k, f.y - 30 * k, f.x + flick * k, f.y - 52 * k);
      ctx.quadraticCurveTo(f.x + 18 * k, f.y - 30 * k, f.x + 20 * k, f.y + 6);
      ctx.fill();
    }
    ctx.restore();
  }

  // ——— Pingouins ———
  function penguin(p, now) {
    const r = s.size;
    let y = p.y;
    if (p.hop > 0) y -= Math.sin((p.hop / 0.4) * Math.PI) * r * 0.45;
    if (p.landing > 0) y -= Math.sin((1 - p.landing / 0.7) * Math.PI) * r * 2.2;
    const x = p.x;
    ctx.save();
    ctx.fillStyle = 'rgba(30, 70, 120, 0.22)';
    ellipse(x, p.y + r * 1.12, r * 0.8, r * 0.2);
    ctx.fillStyle = '#ff9d2e';
    ellipse(x - r * 0.3, y + r * 1.08, r * 0.24, r * 0.12);
    ellipse(x + r * 0.3, y + r * 1.08, r * 0.24, r * 0.12);
    const wing = p.flap > 0 && !p.frozen ? Math.sin(now / 35) * 0.9 : 0.25;
    ctx.fillStyle = '#16202e';
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(x + side * r * 0.68, y + r * 0.15);
      ctx.rotate(side * (0.35 + wing));
      ellipse(0, r * 0.35, r * 0.2, r * 0.48);
      ctx.restore();
    }
    ellipse(x, y + r * 0.3, r * 0.78, r * 0.92);
    ctx.fillStyle = '#f7fbff';
    ellipse(x, y + r * 0.45, r * 0.52, r * 0.7);
    if (p.scarf) {
      ctx.fillStyle = `hsl(${p.hue} 80% 55%)`;
      ctx.beginPath();
      ctx.roundRect(x - r * 0.62, y - r * 0.18, r * 1.24, r * 0.26, r * 0.13);
      ctx.fill();
      ctx.fillRect(x + r * 0.2, y - r * 0.05, r * 0.22, r * 0.5);
    }
    ctx.fillStyle = '#16202e';
    ctx.beginPath();
    ctx.arc(x, y - r * 0.55, r * 0.66, 0, Math.PI * 2);
    ctx.fill();
    const face = faceOf(p);
    ctx.drawImage(face, x - r * 0.55, y - r * 1.1, r * 1.1, r * 1.1);
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.moveTo(x - r * 0.14, y - r * 0.06);
    ctx.lineTo(x + r * 0.14, y - r * 0.06);
    ctx.lineTo(x, y + r * 0.12);
    ctx.closePath();
    ctx.fill();
    hat(p, x, y - r * 1.15, r);
    if (!p.frozen && p.heat < 50) {
      ctx.globalAlpha = ((50 - p.heat) / 50) * 0.5;
      ctx.fillStyle = '#9fd6ff';
      ellipse(x, y - r * 0.1, r * 0.85, r * 1.25);
      ctx.globalAlpha = 1;
    }
    if (p.frozen) iceBlock(p, x, y, r);
    if (p.id === opts.youId) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(x, p.y + r * 1.12, r * 1.05, r * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (p.squawk > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x + r * 0.9, y - r * 1.3, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      text('!', x + r * 0.9, y - r * 1.17, { size: r * 0.5, color: '#16202e', stroke: 0 });
    }
    ctx.restore();
  }

  function hat(p, x, y, r) {
    if (p.nights >= 40) {
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.45, y + r * 0.12);
      for (let i = 0; i <= 4; i++) ctx.lineTo(x - r * 0.45 + (i * r * 0.9) / 4, y - (i % 2 ? r * 0.1 : r * 0.38));
      ctx.lineTo(x + r * 0.45, y + r * 0.12);
      ctx.closePath();
      ctx.fill();
    } else if (p.nights >= 3) {
      ctx.fillStyle = p.nights >= 15 ? GOLD : `hsl(${p.hue} 75% 50%)`;
      ctx.beginPath();
      ctx.ellipse(x, y + r * 0.1, r * 0.5, r * 0.32, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y - r * 0.24, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function iceBlock(p, x, y, r) {
    ctx.fillStyle = 'rgba(190, 230, 255, 0.62)';
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x - r * 0.95, y - r * 1.35, r * 1.9, r * 2.55, r * 0.25);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - r * 0.6, y - r * 1.1);
    ctx.lineTo(x - r * 0.2, y - r * 0.7);
    ctx.moveTo(x + r * 0.5, y + r * 0.3);
    ctx.lineTo(x + r * 0.7, y + r * 0.1);
    ctx.stroke();
    if (p.thaw > 0) {
      const k = Math.min(1, p.thaw / cfg.heat.thawNeed);
      ctx.fillStyle = 'rgba(4,14,36,0.6)';
      ctx.fillRect(x - r * 0.8, y + r * 1.3, r * 1.6, 8);
      ctx.fillStyle = WARM;
      ctx.fillRect(x - r * 0.8, y + r * 1.3, r * 1.6 * k, 8);
    }
  }

  // Dans la foule serrée de la nuit, les noms se chevaucheraient : on garde « Toi » puis les plus récents, sans recouvrement.
  function placeTags(list) {
    const placed = [];
    const rank = (p) => (p.id === opts.youId ? 1e9 : p.tagUntil);
    for (const p of list.sort((a, b) => rank(b) - rank(a))) {
      if (placed.length >= 36) break;
      const box = tagBox(p);
      if (placed.some((q) => box.x < q.x + q.w + 6 && q.x < box.x + box.w + 6 && box.top < q.top + q.h + 4 && q.top < box.top + box.h + 4)) continue;
      placed.push(box);
    }
    for (const box of placed.sort((a, b) => a.top - b.top)) tag(box);
  }

  function tagBox(p) {
    const r = s.size;
    const you = p.id === opts.youId;
    const label = you ? 'Toi' : p.days >= 2 ? `${p.name} · ${p.days} j` : p.name;
    const size = you ? 28 : 22;
    const y = p.y - r * 1.55 - (p.frozen ? r * 0.1 : 0);
    ctx.font = `800 ${size}px ${BODY}`;
    const w = Math.min(ctx.measureText(label).width, 260) + 22;
    return { p, you, label, size, y, w, x: p.x - w / 2, top: y - size, h: size + 14 };
  }

  function tag({ p, you, label, size, y, w }) {
    ctx.save();
    ctx.font = `800 ${size}px ${BODY}`;
    ctx.fillStyle = you ? GOLD : 'rgba(6, 20, 48, 0.85)';
    ctx.beginPath();
    ctx.roundRect(p.x - w / 2, y - size, w, size + 14, (size + 14) / 2);
    ctx.fill();
    ctx.fillStyle = you ? '#16202e' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(label, p.x, y + 2, 260);
    const k = p.frozen ? 0 : p.heat / 100;
    ctx.fillStyle = 'rgba(4,14,36,0.55)';
    ctx.fillRect(p.x - w / 2 + 8, y + 8, w - 16, 5);
    ctx.fillStyle = k > 0.5 ? WARM : k > 0.25 ? '#ffe08a' : '#8fd3ff';
    ctx.fillRect(p.x - w / 2 + 8, y + 8, (w - 16) * k, 5);
    ctx.restore();
  }

  const faces = new Map();
  function faceOf(p) {
    if (p.face) return p.face;
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const x = c.getContext('2d');
    x.beginPath();
    x.arc(48, 48, 46, 0, Math.PI * 2);
    x.clip();
    x.fillStyle = `hsl(${p.hue} 65% 58%)`;
    x.fillRect(0, 0, 96, 96);
    x.fillStyle = '#ffffff';
    x.font = `900 50px ${BODY}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText((Array.from(p.name)[0] || '?').toUpperCase(), 48, 52);
    p.face = c;
    if (cfg.names.photos && p.avatar && !faces.has(p.avatar)) {
      faces.set(p.avatar, 'loading');
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        faces.set(p.avatar, 'ok');
        x.drawImage(img, 0, 0, 96, 96);
        p.face = c;
      };
      img.onerror = () => faces.set(p.avatar, 'error');
      img.src = p.avatar;
    }
    if (faces.size > 3000) faces.clear();
    return c;
  }

  function sparks() {
    ctx.save();
    for (const k of s.sparks) {
      ctx.globalAlpha = 1 - k.age / k.life;
      ctx.fillStyle = k.age < 0.3 ? GOLD : WARM;
      ctx.beginPath();
      ctx.arc(k.x, k.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function snow(dt, amount) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const wind = s.phase === 'night' ? 120 + 200 * (s.t / cfg.cycle.night) : 20;
    const n = Math.round(flakes.length * amount);
    for (let i = 0; i < n; i++) {
      const f = flakes[i];
      f.y += f.v * dt;
      f.x += wind * dt * (f.r / 4);
      if (f.y > H + 10) { f.y = -10; f.x = Math.random() * W; }
      if (f.x > W + 10) f.x = -10;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ——— Interface ———
  function hud(now) {
    const night = s.phase === 'night';
    const len = night ? cfg.cycle.night : cfg.cycle.day;
    const left = Math.max(0, Math.ceil(len - s.t));
    const y = SAFE.top;
    panel(40, y, W - 80, 120, 30);
    text(night ? `NUIT ${s.night}` : 'JOUR', 80, y + 78, { size: 56, color: night ? ICE : GOLD, align: 'left', stroke: 0 });
    text(night ? 'l’aube dans' : 'la nuit dans', W / 2, y + 38, { size: 24, font: BODY, color: ICE, stroke: 0 });
    text(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, W / 2, y + 98, { size: 62, stroke: 0 });
    const temp = night ? Math.round(-12 - 20 * s.wind * (0.4 + 0.6 * (s.t / cfg.cycle.night))) : -6;
    text(`${temp}°C`, W - 80, y + 78, { size: 56, color: night ? '#8fd3ff' : '#ffffff', align: 'right', stroke: 0 });

    const c = colony.counts();
    panel(40, y + 134, W - 80, 54, 27);
    const parts = [`${c.total} pingouins`, `${c.warm} au chaud`, `${c.frozen} gelés`];
    if (c.lost) parts.push(`${c.lost} à la dérive`);
    if (c.beach) parts.push(`${c.beach} sur la plage`);
    text(`${parts.join(' · ')}   ·   record ${s.record}`, W / 2, y + 170, { size: 26, font: BODY, stroke: 0, maxWidth: W - 120 });

    const lines = ticker();
    if (now - tickAt > 4200) { tickAt = now; tickIdx = (tickIdx + 1) % lines.length; }
    panel(70, y + 202, W - 140, 62, 31, 'rgba(255, 179, 92, 0.92)');
    text(lines[tickIdx % lines.length], W / 2, y + 243, { size: 28, font: BODY, color: '#1d1205', stroke: 0, maxWidth: W - 180 });

    const showResults = s.phase === 'day' && s.results && s.t < cfg.cycle.results;
    if (!showResults && s.crack?.state !== 'open') {
      s.feed.slice(0, 4).forEach((f, i) => chip(f.text, 44, 490 + i * 46, f.color, 'left', f.age > 6 ? 1 - (f.age - 6) / 3 : 1, 520));
      const heroes = colony.heroes(3);
      if (heroes.length) {
        chip('HÉROS', W - 44, 490, GOLD, 'right', 1, 300);
        heroes.forEach((h, i) => chip(`${h.name} · ${h.n}`, W - 44, 536 + i * 46, '#ffffff', 'right', 1, 300));
      }
    }

    if (!s.penguins.size) {
      text('Entre dans le LIVE', W / 2, 820, { size: 84, stroke: 14 });
      text('ton pingouin t’attend sur la banquise', W / 2, 890, { size: 38, font: BODY, stroke: 8 });
    }

    const b = s.banners[0];
    if (b) {
      const a = Math.min(1, b.age / 0.2, (b.life - b.age) / 0.4);
      text(b.title, W / 2, 740, { size: 92, color: b.color, stroke: 14, alpha: a });
      text(b.sub, W / 2, 800, { size: 34, font: BODY, stroke: 8, alpha: a, maxWidth: 940 });
    }

    if (showResults) results();
    else if (s.phase === 'day' && left <= 6 && !b) {
      text(`LA NUIT TOMBE DANS ${left}`, W / 2, 740, { size: 70, color: ICE, stroke: 12 });
      text('Tapez l’écran pour faire le plein de chaleur', W / 2, 796, { size: 34, font: BODY, stroke: 8 });
    }
  }

  function ticker() {
    const g = [...cfg.gifts].reverse();
    return [
      'Entre dans le LIVE = tu as ton pingouin avec ta photo',
      'Tape l’écran = tu le réchauffes, et tes voisins aussi',
      'Un voisin a gelé ? Tape près de lui pour le sauver',
      'Abonne-toi = écharpe · Partage = feu de camp',
      `Cadeau ${g[0].min}+ : ${g[0].label.toLowerCase()} · ${g[1].min}+ : ${g[1].label.toLowerCase()} · ${g[2].min}+ : ${g[2].label.toLowerCase()}`,
      'Survis aux nuits pour gagner un bonnet, puis une couronne',
    ];
  }

  function results() {
    const r = s.results;
    panel(80, 500, W - 160, 640, 36, 'rgba(6, 20, 48, 0.96)');
    text(`L’AUBE · NUIT ${r.night}`, W / 2, 580, { size: 64, color: GOLD, stroke: 0 });
    text(`${r.survived} / ${r.total} ont survécu`, W / 2, 660, { size: 54, stroke: 0 });
    if (r.left) text(`${plural(r.left, 'pingouin endormi est rentré', 'pingouins endormis sont rentrés')} chez eux`, W / 2, 704, { size: 24, font: BODY, color: ICE, stroke: 0 });
    const cols = [
      ['HÉROS DE LA NUIT', r.heroes, ['sauvetage', 'sauvetages']],
      ['LÉGENDES', r.legends, ['nuit', 'nuits']],
      ['FLAMMES', r.flames, ['jour', 'jours']],
    ];
    cols.forEach(([title, list, unit], i) => {
      const x = 120 + i * 290;
      text(title, x, 780, { size: 24, font: BODY, color: ICE, align: 'left', stroke: 0, maxWidth: 270 });
      if (!list.length) text('—', x, 830, { size: 30, align: 'left', stroke: 0 });
      list.forEach((e, j) => {
        text(e.name, x, 830 + j * 82, { size: 30, align: 'left', stroke: 0, maxWidth: 260 });
        text(plural(e.n, ...unit), x, 862 + j * 82, { size: 22, font: BODY, color: j === 0 ? GOLD : '#cfe0f5', align: 'left', stroke: 0 });
      });
    });
    text('Survis aux nuits : bonnet à 3, bonnet doré à 15, couronne à 40', W / 2, 1100, { size: 24, font: BODY, color: '#cfe0f5', stroke: 0, maxWidth: 860 });
  }

  // ——— Outils ———
  function plural(n, one, many) { return `${n} ${n > 1 ? many : one}`; }
  function toScreen(c, u, v) {
    const nx = u * Math.cos(c.angle) - v * Math.sin(c.angle);
    const ny = u * Math.sin(c.angle) + v * Math.cos(c.angle);
    return { x: FLOE.cx + nx * FLOE.rx, y: FLOE.cy + ny * FLOE.ry };
  }
  function stroke(pts) {
    ctx.beginPath();
    pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.stroke();
  }
  function ellipse(x, y, rx, ry) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  function chip(str, x, y, color, align, alpha, maxWidth) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `800 24px ${BODY}`;
    const w = Math.min(ctx.measureText(str).width, maxWidth) + 28;
    const left = align === 'right' ? x - w : x;
    ctx.fillStyle = 'rgba(6, 20, 48, 0.78)';
    ctx.beginPath();
    ctx.roundRect(left, y, w, 38, 19);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.fillText(str, left + 14, y + 27, maxWidth);
    ctx.restore();
  }

  function panel(x, y, w, h, r, fill = PANEL) {
    ctx.save();
    ctx.fillStyle = fill;
    ctx.strokeStyle = 'rgba(191, 233, 255, 0.3)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  function text(str, x, y, o = {}) {
    const { size = 40, font = DISPLAY, color = '#ffffff', align = 'center', stroke = 10, alpha = 1, maxWidth } = o;
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = `${font === BODY ? '800 ' : ''}${Math.round(size)}px ${font}`;
    ctx.textAlign = align;
    ctx.lineJoin = 'round';
    if (stroke) { ctx.strokeStyle = INK; ctx.lineWidth = stroke; ctx.strokeText(str, x, y, maxWidth); }
    ctx.fillStyle = color;
    ctx.fillText(str, x, y, maxWidth);
    ctx.restore();
  }

  return { draw };
}

function paintSky(night) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H);
  const sea = HORIZON / H;
  if (night) {
    g.addColorStop(0, '#030a22');
    g.addColorStop(sea, '#0b2252');
    g.addColorStop(sea + 0.002, '#0a2350');
    g.addColorStop(1, '#030d24');
  } else {
    g.addColorStop(0, '#5fa8e6');
    g.addColorStop(sea, '#cde7ff');
    g.addColorStop(sea + 0.002, '#4b9ad8');
    g.addColorStop(1, '#1b578f');
  }
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  if (night) {
    x.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 120; i++) {
      x.beginPath();
      x.arc((i * 337) % W, (i * 173) % HORIZON, 1 + (i % 3) * 0.8, 0, Math.PI * 2);
      x.fill();
    }
  } else {
    x.fillStyle = '#fff6cf';
    x.beginPath();
    x.arc(900, 130, 60, 0, Math.PI * 2);
    x.fill();
  }
  // icebergs lointains à l'horizon
  x.fillStyle = night ? '#1c3a6b' : '#eef7ff';
  for (const [bx, bw, bh] of [[60, 160, 70], [300, 110, 45], [760, 200, 90], [990, 120, 50]]) {
    x.beginPath();
    x.moveTo(bx - bw / 2, HORIZON);
    x.lineTo(bx - bw / 4, HORIZON - bh);
    x.lineTo(bx + bw / 5, HORIZON - bh * 0.8);
    x.lineTo(bx + bw / 2, HORIZON);
    x.closePath();
    x.fill();
  }
  return c;
}

