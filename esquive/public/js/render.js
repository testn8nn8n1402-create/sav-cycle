// Tout ce qui se dessine : caméra ou décor, boules, éclaboussures, interface du LIVE.
import { W, H, SAFE } from './config.js';

const DISPLAY = '"Lilita One", "Arial Black", Impact, sans-serif';
const BODY = '"Nunito", "Segoe UI", system-ui, sans-serif';
const INK = 'rgba(5, 15, 40, 0.9)';
const PANEL = 'rgba(7, 20, 48, 0.8)';
const RED = '#ff5470';
const ICE = '#bfe9ff';
const CYAN = '#4fd8ff';
const GOLD = '#ffd34d';
const SHADE = { '#ffffff': '#9dbde3', '#8fe3ff': '#1f8fc8', '#ffd34d': '#c07a00', '#e8f6ff': '#8fb3dc' };

export function createRenderer(canvas, cfg, game, tracker) {
  const ctx = canvas.getContext('2d');
  const scene = paintScene();
  const flakes = Array.from({ length: 110 }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(2, 7), v: rand(40, 150), w: rand(0, 6.28) }));
  const s = game.s;
  let legendAt = 0;
  let legendIdx = 0;

  function draw(now, dt) {
    const head = tracker.head;
    ctx.save();
    if (s.shake > 0) ctx.translate(rand(-1, 1) * 26 * s.shake, rand(-1, 1) * 26 * s.shake);

    const cam = tracker.mode === 'camera' && tracker.drawVideo(ctx);
    if (!cam) {
      ctx.drawImage(scene, 0, 0);
      avatar(head, now);
    }
    snow(dt, cam ? 0.55 : 1);
    splats(head);
    for (const g of s.groups.values()) wallWarning(g);
    for (const b of s.balls) if (!b.done) target(b);
    const order = s.balls.map((b) => ({ b, ...where(b) })).sort((a, z) => a.scale - z.scale);
    for (const o of order) drawBall(o);
    if (game.shieldOn()) shield(head, now);
    if (s.clock < s.blizzard.until) blizzard(now);
    for (const t of s.texts) {
      const a = 1 - t.age / t.life;
      text(t.text, t.x, t.y, { size: t.size, color: t.color, alpha: a, stroke: 8, maxWidth: 520 });
    }
    if (s.flash > 0) vignette(`rgba(255, 84, 112, ${0.35 * s.flash})`);
    ctx.restore();

    topBar();
    shieldBar(now);
    feed();
    leaders();
    legend(now);
    banners();
    phaseOverlay(now);
    if (cfg.debug) debug(head);
  }

  // ——— Monde ———
  function where(b) {
    if (!b.done || !b.out) {
      const t = b.t;
      const u = 1 - t;
      return {
        x: u * u * b.sx + 2 * u * t * b.cx + t * t * b.tx,
        y: u * u * b.sy + 2 * u * t * b.cy + t * t * b.ty,
        scale: 2.1 - 1.1 * t, alpha: 1,
      };
    }
    const a = b.out.age;
    return { x: b.tx + b.out.vx * a, y: b.ty + b.out.vy * a, scale: Math.max(0.2, 1 - a * 1.6), alpha: b.out.hit ? 0 : 1 - a / 0.45 };
  }

  function drawBall({ b, x, y, scale, alpha }) {
    if (alpha <= 0.01) return;
    const r = b.r * scale;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(5, 15, 40, 0.25)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.15, y + r * 0.25, r, r * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.55, b.color);
    g.addColorStop(1, SHADE[b.color] || '#9dbde3');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(120, 160, 210, 0.35)';
    for (let i = 0; i < 5; i++) {
      const a = b.spin + i * 1.9;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.5, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
    if (b.type === 'ice' || b.type === 'gold') {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = Math.max(2, r * 0.06);
      star(x + r * 0.3, y - r * 0.35, r * 0.28);
    }
    if (!b.done && b.type !== 'wall' && !cfg.names.hide) {
      const size = clamp(26 * scale, 24, 40);
      tag(b.name, x, y - r - size * 0.9, size, b.color === '#ffffff' ? '#ffffff' : b.color);
    }
    ctx.restore();
  }

  function target(b) {
    if (b.group) return;
    const p = b.t;
    const late = p > 0.72;
    ctx.save();
    ctx.globalAlpha = 0.18 + 0.6 * p;
    ctx.strokeStyle = late ? RED : b.color;
    ctx.lineWidth = 5;
    ctx.setLineDash([16, 12]);
    ctx.lineDashOffset = -p * 60;
    ctx.beginPath();
    ctx.arc(b.tx, b.ty, b.r * (1.6 - 0.6 * p), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = late ? 'rgba(255, 84, 112, 0.22)' : 'rgba(191, 233, 255, 0.14)';
    ctx.beginPath();
    ctx.arc(b.tx, b.ty, b.r * p, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function wallWarning(g) {
    const p = Math.min(1, g.age / g.dur);
    const top = g.y - g.r * 1.1;
    const h = g.r * 2.2;
    const left = g.gapX - g.gapW / 2;
    const right = g.gapX + g.gapW / 2;
    ctx.save();
    ctx.fillStyle = `rgba(232, 246, 255, ${0.12 + 0.3 * p})`;
    ctx.fillRect(0, top, left, h);
    ctx.fillRect(right, top, W - right, h);
    ctx.strokeStyle = p > 0.7 ? RED : CYAN;
    ctx.lineWidth = 6;
    ctx.setLineDash([18, 12]);
    ctx.strokeRect(left, top, g.gapW, h);
    ctx.restore();
    if (p < 0.95) text('BRÈCHE', g.gapX, top - 18, { size: 40, color: CYAN, stroke: 8 });
  }

  function splats(head) {
    for (const x of s.splats) {
      const a = 1 - (x.age / x.life) ** 2;
      const cx = head.x + x.ox * head.w;
      const cy = head.y + x.oy * head.h + x.age * 14;
      blob(cx, cy, x.r, x.seed, a);
    }
  }

  function blob(cx, cy, r, seed, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(150, 185, 225, 0.55)';
    ctx.beginPath();
    ctx.arc(cx + 4, cy + 6, r * 0.82, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f7fbff';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = seed + i * 0.785 + Math.sin(seed * (i + 1)) * 0.3;
      const d = r * (0.75 + 0.35 * Math.abs(Math.sin(seed + i * 3.1)));
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r * (0.16 + 0.12 * Math.abs(Math.cos(seed * i))), 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 3; i++) {
      const dx = (i - 1) * r * 0.45 + Math.sin(seed + i) * 8;
      const len = r * (0.5 + 0.5 * Math.abs(Math.sin(seed * (i + 2))));
      ctx.beginPath();
      ctx.roundRect(cx + dx - r * 0.09, cy, r * 0.18, r * 0.6 + len, r * 0.09);
      ctx.fill();
    }
    ctx.restore();
  }

  function shield(head, now) {
    const left = s.shield.until - s.clock;
    const pulse = 0.5 + 0.5 * Math.sin(now / 120);
    ctx.save();
    ctx.globalAlpha = left < 1.5 ? 0.4 + 0.5 * pulse : 0.85;
    ctx.strokeStyle = CYAN;
    ctx.lineWidth = 10;
    ctx.fillStyle = 'rgba(79, 216, 255, 0.14)';
    ctx.beginPath();
    ctx.ellipse(head.x, head.y, head.w * 0.85, head.h * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function blizzard(now) {
    ctx.save();
    ctx.fillStyle = 'rgba(235, 245, 255, 0.22)';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 60; i++) {
      const y = (i * 97 + now * 0.9) % H;
      const x = (i * 211 + now * 1.6) % (W + 200) - 100;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 70, y + 18);
      ctx.stroke();
    }
    ctx.restore();
  }

  function snow(dt, amount) {
    ctx.save();
    ctx.fillStyle = `rgba(255,255,255,${0.75 * amount})`;
    const n = Math.round(flakes.length * amount);
    for (let i = 0; i < n; i++) {
      const f = flakes[i];
      f.y += f.v * dt;
      f.w += dt;
      f.x += Math.sin(f.w) * 20 * dt;
      if (f.y > H + 10) { f.y = -10; f.x = rand(0, W); }
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function avatar(head, now) {
    const { x, y, w, h } = head;
    const hurt = s.flash > 0.25;
    ctx.save();
    // corps + écharpe
    ctx.fillStyle = '#2a62c9';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x - w * 1.3, H + 10);
    ctx.lineTo(x - w * 1.25, y + h * 1.1);
    ctx.quadraticCurveTo(x - w * 1.2, y + h * 0.45, x, y + h * 0.42);
    ctx.quadraticCurveTo(x + w * 1.2, y + h * 0.45, x + w * 1.25, y + h * 1.1);
    ctx.lineTo(x + w * 1.3, H + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(5, 15, 40, 0.45)';
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.6);
    ctx.lineTo(x, H);
    ctx.stroke();
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.roundRect(x - w * 0.55, y + h * 0.36, w * 1.1, h * 0.2, h * 0.1);
    ctx.fill();
    ctx.fillRect(x + w * 0.18, y + h * 0.42, w * 0.2, h * 0.5);
    // visage
    ctx.fillStyle = '#f3c6a2';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(x, y + h * 0.05, w * 0.46, h * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // bonnet
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.ellipse(x, y - h * 0.12, w * 0.48, h * 0.34, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(x - w * 0.52, y - h * 0.16, w * 1.04, h * 0.13, h * 0.06);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y - h * 0.47, w * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // yeux qui suivent la boule la plus proche de l'impact
    const next = s.balls.filter((b) => !b.done).sort((a, z) => z.t - a.t)[0];
    const lookX = next ? clamp((next.tx - x) / w, -1, 1) * 7 : Math.sin(now / 900) * 4;
    const lookY = next ? clamp((next.ty - y) / h, -1, 1) * 5 : 0;
    for (const side of [-1, 1]) {
      const ex = x + side * w * 0.17;
      const ey = y + h * 0.04;
      if (hurt) {
        ctx.beginPath();
        ctx.moveTo(ex - 12, ey - 12); ctx.lineTo(ex + 12, ey + 12);
        ctx.moveTo(ex + 12, ey - 12); ctx.lineTo(ex - 12, ey + 12);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex, ey, w * 0.075, h * 0.07, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(ex + lookX, ey + lookY, w * 0.035, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = INK;
    ctx.beginPath();
    if (hurt || (next && next.t > 0.7)) ctx.ellipse(x, y + h * 0.24, w * 0.06, h * 0.06, 0, 0, Math.PI * 2);
    else ctx.ellipse(x, y + h * 0.2, w * 0.13, h * 0.06, 0, 0, Math.PI);
    ctx.fill();
    ctx.restore();
  }

  // ——— Interface ———
  function topBar() {
    const y = SAFE.top;
    const hgt = 128;
    panel(40, y, W - 80, hgt, 30);
    for (let i = 0; i < cfg.round.hp; i++) heart(96 + i * 60, y + 64, 24, i < s.hp || s.phase !== 'play' && s.phase !== 'ko');
    const playing = s.phase === 'play';
    const secs = Math.ceil(s.timeLeft);
    const clock = playing ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : '–';
    text(s.round ? `MANCHE ${s.round}` : 'ESQUIVE', W / 2, y + 36, { size: 28, color: ICE, font: BODY });
    text(clock, W / 2, y + 104, { size: 76, color: playing && secs <= 10 ? RED : '#ffffff' });
    text('SÉRIE', W - 90, y + 40, { size: 26, color: ICE, font: BODY, align: 'right' });
    text(`×${s.streak}`, W - 90, y + 98, { size: 60, color: s.streak ? GOLD : '#ffffff', align: 'right' });
    text(`record ×${s.best}`, W - 200, y + 40, { size: 24, color: 'rgba(191,233,255,0.75)', font: BODY, align: 'right' });
    if (playing) {
      const p = clamp(s.timeLeft / cfg.round.duration, 0, 1);
      ctx.fillStyle = 'rgba(191,233,255,0.18)';
      ctx.fillRect(70, y + hgt - 12, W - 140, 6);
      ctx.fillStyle = secs <= 10 ? RED : CYAN;
      ctx.fillRect(70, y + hgt - 12, (W - 140) * p, 6);
    }
  }

  function shieldBar(now) {
    const y = SAFE.top + 146;
    const on = game.shieldOn();
    const p = on ? (s.shield.until - s.clock) / cfg.shield.duration : s.shield.likes / cfg.shield.likesNeeded;
    panel(40, y, W - 80, 52, 26);
    ctx.fillStyle = on ? `rgba(79,216,255,${0.55 + 0.3 * Math.sin(now / 110)})` : 'rgba(79,216,255,0.75)';
    ctx.beginPath();
    ctx.roundRect(46, y + 6, Math.max(0, (W - 92) * clamp(p, 0, 1)), 40, 20);
    ctx.fill();
    const label = on ? `BOUCLIER ACTIF · ${Math.ceil(s.shield.until - s.clock)} s` : `Bouclier des likes · ${s.shield.likes} / ${cfg.shield.likesNeeded}`;
    text(label, W / 2, y + 37, { size: 28, font: BODY, stroke: 6 });
  }

  function feed() {
    if (s.phase === 'board' || s.phase === 'idle') return;
    s.feed.forEach((f, i) => {
      const a = f.age > 6 ? 1 - (f.age - 6) / 3 : 1;
      text(f.text, 52, 450 + i * 48, { size: 30, font: BODY, color: f.color, align: 'left', alpha: a, stroke: 7, maxWidth: 560 });
    });
  }

  function leaders() {
    const top = game.leaders(3);
    if (!top.length || s.phase === 'board' || s.phase === 'idle') return;
    text('TOP LANCEURS', W - 52, 450, { size: 26, font: BODY, color: ICE, align: 'right', stroke: 6 });
    top.forEach((p, i) => {
      text(`${p.name}  ${p.hits}`, W - 52, 498 + i * 46, { size: 32, color: i === 0 ? GOLD : '#ffffff', align: 'right', stroke: 7, maxWidth: 380 });
    });
  }

  function legend(now) {
    const lines = legendLines();
    if (now - legendAt > 4200) { legendAt = now; legendIdx = (legendIdx + 1) % lines.length; }
    if (s.phase === 'idle' || s.phase === 'board') return;
    const y = SAFE.bottom - 60;
    panel(60, y - 46, W - 120, 76, 38);
    text(lines[legendIdx], W / 2, y + 6, { size: 32, font: BODY, stroke: 0, maxWidth: W - 170 });
  }

  function legendLines() {
    const g = [...cfg.gifts].reverse();
    return [
      'Écris un commentaire = tu lances une boule',
      'Like = bouclier pour l’hôte · Abonne-toi = boule dorée',
      `Cadeau ${g[0].min}+ pièce : ${g[0].label.toLowerCase()} · ${g[1].min}+ : ${g[1].label.toLowerCase()}`,
      `${g[2].min}+ pièces : ${g[2].label.toLowerCase()} · ${g[3].min}+ : ${g[3].label.toLowerCase()}`,
      'Partage le LIVE = rafale de 3 boules',
    ];
  }

  function banners() {
    const b = s.banners[0];
    if (!b) return;
    const inA = Math.min(1, b.age / 0.18);
    const outA = b.age > b.life - 0.4 ? (b.life - b.age) / 0.4 : 1;
    const y = 1030;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(inA, outA));
    ctx.translate(W / 2, y);
    const sc = 0.6 + 0.4 * easeOutBack(inA);
    ctx.scale(sc, sc);
    text(b.title, 0, 0, { size: 96, color: b.color, stroke: 14 });
    text(b.sub, 0, 62, { size: 38, font: BODY, stroke: 8, maxWidth: 900 });
    ctx.restore();
  }

  function phaseOverlay(now) {
    if (s.paused) return pauseScreen();
    switch (s.phase) {
      case 'idle': return idleScreen();
      case 'countdown': {
        const n = Math.ceil(cfg.round.countdown - s.t);
        const f = s.t % 1;
        text(n > 0 ? String(n) : 'GO', W / 2, 960, { size: 260 * (1.25 - 0.25 * f), color: '#ffffff', stroke: 20, alpha: 1 - f * 0.4 });
        text('Esquive les boules !', W / 2, 1060, { size: 48, font: BODY, stroke: 9 });
        return;
      }
      case 'ko': {
        vignette('rgba(220, 240, 255, 0.55)');
        text('ENSEVELI !', W / 2, 760, { size: 150, color: '#ffffff', stroke: 18 });
        if (s.finisher) text(`Coup de grâce : ${s.finisher}`, W / 2, 860, { size: 54, color: RED, stroke: 10, maxWidth: 960 });
        text('Le chat a gagné cette manche', W / 2, 930, { size: 38, font: BODY, stroke: 8 });
        return;
      }
      case 'survived':
        text('SURVÉCU !', W / 2, 760, { size: 150, color: GOLD, stroke: 18 });
        text(`Série ×${s.streak}`, W / 2, 860, { size: 64, stroke: 10 });
        text('Prochaine manche : boules plus rapides', W / 2, 930, { size: 38, font: BODY, stroke: 8 });
        return;
      case 'board': return boardScreen();
      default:
    }
  }

  function idleScreen() {
    shade(0.55);
    text('ESQUIVE', W / 2, 560, { size: 190, color: '#ffffff', stroke: 22 });
    text('Ton commentaire = une boule de neige', W / 2, 650, { size: 48, font: BODY, stroke: 9 });
    text('sur la tête de l’hôte', W / 2, 708, { size: 48, font: BODY, stroke: 9 });
    rulesCard(780);
    const waiting = s.present > 0.5;
    const ask = tracker.mode === 'camera' ? 'En attente de l’hôte devant la caméra…' : 'Bouge la souris ou le doigt pour commencer';
    text(waiting ? ask : 'La partie commence…', W / 2, 1190, { size: 36, font: BODY, color: waiting ? ICE : GOLD, stroke: 8 });
  }

  function rulesCard(y) {
    const g = [...cfg.gifts].reverse();
    const rows = [
      ['Commentaire', 'une boule de neige avec ton pseudo'],
      ['Like', 'remplit le bouclier de l’hôte'],
      ['Abonnement', 'boule dorée'],
      ['Partage', 'rafale de 3 boules'],
      [`Cadeau ${g[0].min}+`, `${g[0].label.toLowerCase()} · ${g[0].desc}`],
      [`Cadeau ${g[1].min}+`, `${g[1].label.toLowerCase()} · ${g[1].desc}`],
      [`Cadeau ${g[2].min}+`, `${g[2].label.toLowerCase()} · ${g[2].desc}`],
      [`Cadeau ${g[3].min}+`, `${g[3].label.toLowerCase()} · ${g[3].desc}`],
    ];
    panel(90, y, W - 180, 44 + rows.length * 44, 28);
    rows.forEach(([k, v], i) => {
      text(k, 130, y + 58 + i * 44, { size: 30, color: i < 4 ? ICE : GOLD, align: 'left', stroke: 0 });
      text(v, 400, y + 58 + i * 44, { size: 28, font: BODY, align: 'left', stroke: 0, maxWidth: 560 });
    });
  }

  function boardScreen() {
    shade(0.5);
    const top = game.leaders(5);
    panel(90, 430, W - 180, 640, 36);
    text('CLASSEMENT', W / 2, 520, { size: 84, color: '#ffffff', stroke: 12 });
    text('boules qui ont touché · coups de grâce', W / 2, 570, { size: 28, font: BODY, color: ICE, stroke: 0 });
    if (!top.length) text('Personne n’a encore touché l’hôte…', W / 2, 760, { size: 38, font: BODY, stroke: 0 });
    top.forEach((p, i) => {
      const y = 650 + i * 76;
      text(`${i + 1}`, 150, y, { size: 52, color: i === 0 ? GOLD : ICE, align: 'left', stroke: 0 });
      text(p.name, 220, y, { size: 44, align: 'left', stroke: 0, maxWidth: 480 });
      text(String(p.hits), W - 260, y, { size: 48, color: '#ffffff', align: 'right', stroke: 0 });
      text(p.finals ? `${p.finals} KO` : '', W - 130, y, { size: 34, color: RED, align: 'right', stroke: 0 });
    });
    const left = Math.max(0, Math.ceil(cfg.round.board - s.t));
    text(`Record de survie ×${s.best} · prochaine manche dans ${left} s`, W / 2, 1030, { size: 32, font: BODY, color: ICE, stroke: 0, maxWidth: 860 });
    text('Commente maintenant : ta boule partira dès le départ', W / 2, 1150, { size: 36, font: BODY, stroke: 8 });
  }

  function pauseScreen() {
    shade(0.62);
    text('PAUSE', W / 2, 800, { size: 170, stroke: 20 });
    if (s.paused.reason === 'absent') {
      const cam = tracker.mode === 'camera';
      text(cam ? 'L’hôte n’est plus devant la caméra.' : 'L’hôte ne bouge plus.', W / 2, 900, { size: 42, font: BODY, stroke: 8 });
      text(cam ? 'Le jeu reprend tout seul à son retour.' : 'Bouge la souris pour reprendre.', W / 2, 956, { size: 42, font: BODY, color: ICE, stroke: 8 });
    } else {
      text('Pause demandée par l’hôte', W / 2, 900, { size: 42, font: BODY, stroke: 8 });
    }
  }

  function debug(head) {
    ctx.save();
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(head.x, head.y, head.w / 2, head.h / 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    text(`${tracker.mode} · file ${s.queue.length}+${s.priority.length} · en vol ${s.balls.length} · absent ${s.present.toFixed(1)} s`, W / 2, H - 40, { size: 26, font: BODY, color: '#00ff88', stroke: 5 });
  }

  // ——— Petits outils de dessin ———
  function text(str, x, y, o = {}) {
    const { size = 40, font = DISPLAY, color = '#ffffff', align = 'center', stroke = 10, alpha = 1, maxWidth } = o;
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = `${font === BODY ? '800 ' : ''}${Math.round(size)}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    if (stroke) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = stroke;
      ctx.strokeText(str, x, y, maxWidth);
    }
    ctx.fillStyle = color;
    ctx.fillText(str, x, y, maxWidth);
    ctx.restore();
  }

  function tag(str, x, y, size, color) {
    ctx.save();
    ctx.font = `800 ${Math.round(size)}px ${BODY}`;
    const w = Math.min(ctx.measureText(str).width, 320) + size * 0.9;
    ctx.fillStyle = 'rgba(7, 20, 48, 0.82)';
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - size * 0.85, w, size * 1.25, size * 0.6);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(str, x, y + size * 0.05, 320);
    ctx.restore();
  }

  function panel(x, y, w, h, r) {
    ctx.save();
    ctx.fillStyle = PANEL;
    ctx.strokeStyle = 'rgba(191, 233, 255, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function heart(x, y, r, full) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y + r * 0.9);
    ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.8, y - r * 1.3, x, y - r * 0.45);
    ctx.bezierCurveTo(x + r * 0.8, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
    ctx.fillStyle = full ? RED : 'rgba(191, 233, 255, 0.15)';
    ctx.fill();
    ctx.strokeStyle = full ? '#ffffff' : 'rgba(191, 233, 255, 0.5)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  function star(x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3;
      ctx.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r);
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.stroke();
  }

  function shade(a) {
    ctx.fillStyle = `rgba(5, 15, 40, ${a})`;
    ctx.fillRect(0, 0, W, H);
  }

  function vignette(color) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, color);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  return { draw };
}

// Décor de nuit d'hiver pour le mode sans caméra, peint une seule fois.
function paintScene() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#061232');
  sky.addColorStop(0.6, '#173d7d');
  sky.addColorStop(1, '#2a5ea6');
  x.fillStyle = sky;
  x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 90; i++) {
    x.beginPath();
    x.arc((i * 337) % W, (i * 151) % (H * 0.5), 1 + (i % 3), 0, Math.PI * 2);
    x.fill();
  }
  x.fillStyle = '#fdf6d8';
  x.beginPath();
  x.arc(820, 420, 70, 0, Math.PI * 2);
  x.fill();
  hills(x, 1300, '#c7dcf6', 90);
  for (let i = 0; i < 9; i++) pine(x, 60 + i * 125 + (i % 2) * 40, 1290 + (i % 3) * 20, 90 + (i % 4) * 25);
  hills(x, 1480, '#e8f2ff', 60);
  return c;
}

function hills(x, y, color, amp) {
  x.fillStyle = color;
  x.beginPath();
  x.moveTo(0, H);
  for (let i = 0; i <= W; i += 20) x.lineTo(i, y - Math.sin(i / 170) * amp - Math.sin(i / 63) * amp * 0.25);
  x.lineTo(W, H);
  x.closePath();
  x.fill();
}

function pine(x, px, py, h) {
  x.fillStyle = '#0d2a55';
  for (let i = 0; i < 3; i++) {
    const w = h * (0.55 - i * 0.12);
    const top = py - h * (0.45 + i * 0.27);
    x.beginPath();
    x.moveTo(px, top - h * 0.25);
    x.lineTo(px - w, top + h * 0.3);
    x.lineTo(px + w, top + h * 0.3);
    x.closePath();
    x.fill();
  }
}

function rand(a, b) { return a + Math.random() * (b - a); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function easeOutBack(t) { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; }
