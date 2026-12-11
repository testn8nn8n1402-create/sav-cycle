import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createColony } from '../public/js/colony.js';
import { createStore } from '../public/js/store.js';
import { DEFAULTS } from '../public/js/config.js';
import { normalize, createGiftTracker } from '../public/js/normalize.js';

const silent = new Proxy({}, { get: () => () => {} });
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const viewer = (i) => ({ id: `v${i}`, handle: `v${i}`, nick: `Viewer ${i}`, avatar: '' });

function setup() {
  const cfg = structuredClone(DEFAULTS);
  cfg.cycle.crack = 0;
  const store = createStore(memory());
  const colony = createColony(cfg, silent, store);
  const run = (secs, each) => { for (let t = 0; t < secs; t += 0.05) { each?.(t); colony.update(0.05); } };
  return { cfg, store, colony, run };
}

test('entrer dans le LIVE suffit pour avoir son pingouin', () => {
  const { colony } = setup();
  colony.ingest({ kind: 'join', user: viewer(1) });
  colony.ingest({ kind: 'like', user: viewer(2), likes: 5 });
  assert.equal(colony.s.penguins.size, 2);
});

test('sans taper, un pingouin gèle pendant la nuit ; en tapant, il tient', () => {
  for (const taps of [false, true]) {
    const { colony, run } = setup();
    colony.ingest({ kind: 'join', user: viewer(1) });
    run(1);
    colony.skip(); // la nuit tombe
    run(40, (t) => { if (taps && Math.round(t * 20) % 100 === 0) colony.ingest({ kind: 'like', user: viewer(1), likes: 15 }); });
    assert.equal(colony.s.penguins.get('v1').frozen, !taps);
  }
});

test('les taps d’un voisin réchauffent aussi les pingouins qui ne tapent pas', () => {
  const { colony, run } = setup();
  colony.ingest({ kind: 'join', user: viewer(1) });
  colony.ingest({ kind: 'join', user: viewer(2) });
  run(1);
  colony.skip();
  run(40, (t) => { if (Math.round(t * 20) % 60 === 0) colony.ingest({ kind: 'like', user: viewer(2), likes: 15 }); });
  assert.equal(colony.s.penguins.get('v1').frozen, false, 'blotti contre un voisin actif, il tient');
});

test('taper à côté d’un voisin gelé le dégèle et compte un sauvetage', () => {
  const { colony, run } = setup();
  colony.ingest({ kind: 'join', user: viewer(1) });
  colony.ingest({ kind: 'join', user: viewer(2) });
  run(1);
  const [a, b] = [colony.s.penguins.get('v1'), colony.s.penguins.get('v2')];
  b.x = a.x + colony.s.size * 1.5;
  b.y = a.y;
  colony.skip();
  a.heat = 0.01;
  run(0.1);
  assert.equal(a.frozen, true);
  for (let i = 0; i < 5; i++) colony.ingest({ kind: 'like', user: viewer(2), likes: 15 });
  assert.equal(a.frozen, false);
  assert.equal(b.saves, 1);
  assert.equal(colony.heroes(1)[0].name, 'Viewer 2');
});

test('à l’aube, les survivants gagnent une nuit, gardée d’un LIVE à l’autre', () => {
  const { colony, store, cfg, run } = setup();
  colony.ingest({ kind: 'join', user: viewer(1) });
  run(1);
  colony.skip();
  run(cfg.cycle.night + 1, () => colony.ingest({ kind: 'like', user: viewer(1), likes: 2 }));
  assert.equal(colony.s.phase, 'day');
  assert.equal(colony.s.results.survived, 1);
  assert.equal(store.get('v1').nights, 1);
});

test('un pingouin gelé deux nuits sans aucun tap rentre chez lui', () => {
  const { colony, run } = setup();
  colony.ingest({ kind: 'join', user: viewer(1) });
  run(1);
  for (let n = 0; n < 2; n++) { colony.skip(); run(40); colony.skip(); run(1); }
  assert.equal(colony.s.penguins.has('v1'), false);
});

test('fissure : assez de taps retiennent le bloc, sinon il dérive', () => {
  for (const tapEnough of [true, false]) {
    const { colony, cfg, run } = setup();
    cfg.cycle.crack = 1;
    for (let i = 0; i < 30; i++) colony.ingest({ kind: 'join', user: viewer(i) });
    run(1);
    colony.skip();
    let tries = 0;
    while (!colony.s.crack && tries++ < 200) run(0.5, () => { for (const p of colony.s.penguins.values()) p.heat = 100; });
    assert.ok(colony.s.crack, 'une fissure apparaît');
    const c = colony.s.crack;
    if (tapEnough) colony.ingest({ kind: 'like', user: viewer(0), likes: c.need });
    run(cfg.crack.window + 1, () => { for (const p of colony.s.penguins.values()) if (!p.lost) p.heat = 100; });
    const lost = [...colony.s.penguins.values()].filter((p) => p.lost).length;
    if (tapEnough) assert.equal(lost, 0);
    else assert.ok(lost >= 3);
  }
});

test('les cadeaux ont un effet fixe, sans hasard', () => {
  const { colony } = setup();
  colony.ingest({ kind: 'join', user: viewer(1) });
  colony.ingest({ kind: 'gift', user: viewer(1), coins: 100, count: 1, giftName: 'X' });
  assert.equal(colony.s.fires.length, 1);
  colony.ingest({ kind: 'gift', user: viewer(1), coins: 999, count: 1, giftName: 'Y' });
  assert.ok(colony.s.aurora > 0);
});

test('banquise pleine : les inactifs gelés laissent leur place, sinon on attend sur la plage', () => {
  const { colony, cfg } = setup();
  cfg.colony.max = 3;
  for (let i = 0; i < 3; i++) colony.ingest({ kind: 'join', user: viewer(i) });
  colony.ingest({ kind: 'join', user: viewer(9) });
  assert.equal(colony.counts().beach, 1);
  colony.s.penguins.get('v0').frozen = true;
  colony.ingest({ kind: 'join', user: viewer(9) });
  assert.equal(colony.s.penguins.has('v9'), true);
  assert.equal(colony.s.penguins.has('v0'), false);
});

test('série de jours de présence', () => {
  const store = createStore(memory());
  assert.equal(store.visit('a', '2026-12-09').days, 1);
  assert.equal(store.visit('a', '2026-12-10').days, 2);
  assert.equal(store.visit('a', '2026-12-10').days, 2);
  assert.equal(store.visit('a', '2026-12-13').days, 1);
});

test('arrivée et photo de profil lues depuis TikTok-Live-Connector', () => {
  const ev = normalize('member', { user: { userId: '5', uniqueId: 'lila', nickname: 'Lila', profilePicture: { url: ['https://p16-sign.tiktokcdn.com/a.webp'] } } }, createGiftTracker());
  assert.equal(ev.kind, 'join');
  assert.equal(ev.user.avatar, 'https://p16-sign.tiktokcdn.com/a.webp');
  const flat = normalize('like', { userId: '6', uniqueId: 'b', profilePictureUrl: 'javascript:alert(1)', likeCount: 3 }, createGiftTracker());
  assert.equal(flat.user.avatar, '', 'une adresse douteuse est ignorée');
});

test('le vent se lève quand personne ne gèle, et retombe quand la colonie gèle trop', () => {
  const { colony, cfg, run } = setup();
  for (let i = 0; i < 20; i++) colony.ingest({ kind: 'join', user: viewer(i) });
  run(1);
  colony.skip();
  const start = colony.s.wind;
  run(cfg.cycle.night * 0.6, () => { for (const p of colony.s.penguins.values()) p.heat = 100; });
  assert.ok(colony.s.wind > start + 0.5, 'personne ne gèle : le vent forcit');
  const high = colony.s.wind;
  for (const p of colony.s.penguins.values()) { p.frozen = true; p.heat = 0; }
  run(2);
  assert.ok(colony.s.wind < high, 'tout le monde gèle : le vent faiblit');
});

test('l’objectif d’une fissure suit le rythme réel des likes du LIVE', () => {
  const needFor = (likesPerSecond) => {
    const { colony, cfg, run } = setup();
    cfg.cycle.crack = 1;
    for (let i = 0; i < 30; i++) colony.ingest({ kind: 'join', user: viewer(i) });
    run(40, () => { colony.ingest({ kind: 'like', user: viewer(0), likes: likesPerSecond / 20 }); for (const p of colony.s.penguins.values()) p.heat = 100; });
    colony.skip();
    let tries = 0;
    while (!colony.s.crack && tries++ < 200) run(0.5, () => { colony.ingest({ kind: 'like', user: viewer(0), likes: likesPerSecond / 20 }); for (const p of colony.s.penguins.values()) p.heat = 100; });
    return colony.s.crack.need;
  };
  const calm = needFor(20);
  const busy = needFor(400);
  assert.ok(busy > calm * 5, `petit LIVE ${calm}, gros LIVE ${busy}`);
});

test('les voisins réchauffent, mais jamais assez pour remplacer ses propres taps', () => {
  const { colony, run } = setup();
  colony.ingest({ kind: 'join', user: viewer(1) });
  colony.ingest({ kind: 'join', user: viewer(2) });
  run(1);
  const [a, b] = [colony.s.penguins.get('v1'), colony.s.penguins.get('v2')];
  b.x = a.x + colony.s.size * 1.5;
  b.y = a.y;
  a.heat = 10;
  run(0.05);
  const before = a.heat;
  for (let i = 0; i < 20; i++) colony.ingest({ kind: 'like', user: viewer(2), likes: 15 });
  assert.ok(a.heat - before <= 3, 'une rafale de 300 likes du voisin donne au plus quelques points');
});
