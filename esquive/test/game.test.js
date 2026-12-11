import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../public/js/game.js';
import { DEFAULTS } from '../public/js/config.js';

const silent = new Proxy({}, { get: () => () => {} });

function setup(overrides = {}) {
  const cfg = structuredClone(DEFAULTS);
  Object.assign(cfg.round, { autoStart: false, countdown: 0.1 }, overrides);
  let now = 0;
  const tracker = { mode: 'camera', head: { x: 540, y: 800, w: 240, h: 300 }, absentFor: () => 0 };
  const game = createGame(cfg, tracker, silent);
  const step = (secs, each) => {
    for (let t = 0; t < secs; t += 0.02) { now += 20; each?.(); game.update(0.02, now); }
  };
  game.toggle(); // idle → compte à rebours
  step(0.2); // → manche en cours
  return { cfg, tracker, game, step };
}
const viewer = (i) => ({ id: `v${i}`, handle: `v${i}`, nick: `Viewer ${i}` });

test('une boule qui arrive sur la tête fait perdre une vie et crédite le lanceur', () => {
  const { game, step } = setup();
  assert.equal(game.s.phase, 'play');
  game.ingest({ kind: 'chat', user: viewer(1) });
  step(3);
  assert.equal(game.s.hp, 4);
  assert.equal(game.leaders(1)[0].name, 'Viewer 1');
});

test('s’éloigner avant l’impact = esquive', () => {
  const { game, tracker, step } = setup();
  game.ingest({ kind: 'chat', user: viewer(1) });
  step(0.6);
  tracker.head.x = 120; // l'hôte se penche franchement de côté
  step(3);
  assert.equal(game.s.hp, 5);
  assert.equal(game.s.dodges, 1);
});

test('cinq touches = enseveli, la série retombe à zéro, le coup de grâce est attribué', () => {
  const { game, step } = setup();
  game.s.streak = 3;
  for (let i = 0; i < 8; i++) game.ingest({ kind: 'chat', user: viewer(i) });
  step(8);
  assert.notEqual(game.s.phase, 'play');
  assert.equal(game.s.streak, 0);
  assert.ok(game.s.finisher);
  assert.equal(game.leaders(10).reduce((n, p) => n + p.finals, 0), 1);
});

test('survivre à toute la manche augmente la série et le record', () => {
  const { game, step } = setup({ duration: 2 });
  step(2.5);
  assert.equal(game.s.phase, 'survived');
  assert.equal(game.s.streak, 1);
  assert.equal(game.s.best, 1);
});

test('un même spectateur ne lance pas plus d’une boule toutes les 1,5 s', () => {
  const { game } = setup();
  for (let i = 0; i < 10; i++) game.ingest({ kind: 'chat', user: viewer(1) });
  assert.equal(game.s.queue.length, 1);
});

test('assez de likes = bouclier, et le bouclier bloque les boules', () => {
  const { game, cfg, step } = setup();
  game.ingest({ kind: 'like', user: viewer(9), likes: cfg.shield.likesNeeded });
  assert.ok(game.shieldOn());
  game.ingest({ kind: 'chat', user: viewer(1) });
  step(3);
  assert.equal(game.s.hp, 5);
});

test('les effets des cadeaux sont fixes : même cadeau, même effet', () => {
  const { game } = setup();
  game.ingest({ kind: 'gift', user: viewer(2), coins: 1, count: 3, giftName: 'Rose' });
  game.ingest({ kind: 'gift', user: viewer(3), coins: 30, count: 1, giftName: 'Bonnet' });
  game.ingest({ kind: 'gift', user: viewer(4), coins: 199, count: 1, giftName: 'Bonhomme' });
  assert.deepEqual(game.s.priority.map((x) => x.type), ['ice', 'ice', 'ice', 'giant', 'wall']);
  game.ingest({ kind: 'gift', user: viewer(5), coins: 999, count: 1, giftName: 'Tempête' });
  assert.ok(game.s.blizzard.until > game.s.clock);
});

test('l’hôte absent met le jeu en pause, son retour le relance', () => {
  const cfg = structuredClone(DEFAULTS);
  cfg.round.autoStart = false;
  let away = 0;
  const tracker = { mode: 'camera', head: { x: 540, y: 800, w: 240, h: 300 }, absentFor: () => away };
  const game = createGame(cfg, tracker, silent);
  game.toggle();
  game.update(0.02, 0);
  away = cfg.absence.pauseAfter + 1;
  game.update(0.02, 0);
  assert.equal(game.s.paused?.reason, 'absent');
  away = 0;
  for (let i = 0; i < 60; i++) game.update(0.02, 0);
  assert.equal(game.s.paused, null);
});
