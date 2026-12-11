import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, createGiftTracker, displayName } from '../public/js/normalize.js';
import { DEFAULTS } from '../public/js/config.js';

test('commentaire au format v2 (utilisateur imbriqué)', () => {
  const ev = normalize('chat', { user: { userId: '42', uniqueId: 'lila.snow', nickname: 'Lila' }, comment: '  vise  mieux ' }, createGiftTracker());
  assert.deepEqual(ev, { kind: 'chat', user: { id: '42', handle: 'lila.snow', nick: 'Lila' }, text: 'vise mieux' });
});

test('commentaire au format à plat (v1 / TikFinity)', () => {
  const ev = normalize('chat', { userId: '7', uniqueId: 'tom', nickname: 'Tom', comment: 'salut' }, createGiftTracker());
  assert.equal(ev.user.id, '7');
  assert.equal(ev.user.nick, 'Tom');
});

test('une série de Roses ne compte que les nouvelles', () => {
  const gifts = createGiftTracker(() => 0);
  const base = { user: { userId: '1', uniqueId: 'a' }, giftId: 5655, groupId: 'g1', giftDetails: { giftType: 1, diamondCount: 1, giftName: 'Rose' } };
  const counts = [1, 2, 5].map((n) => normalize('gift', { ...base, repeatCount: n, repeatEnd: 0 }, gifts)?.count);
  assert.deepEqual(counts, [1, 1, 3]);
  assert.equal(normalize('gift', { ...base, repeatCount: 5, repeatEnd: 1 }, gifts), null, 'la fin de série ne relance rien');
  assert.equal(normalize('gift', { ...base, groupId: 'g2', repeatCount: 1, repeatEnd: 0 }, gifts).count, 1, 'nouvelle série');
});

test('cadeau non cumulable : valeur et nom', () => {
  const ev = normalize('gift', { uniqueId: 'b', userId: '2', giftType: 2, diamondCount: 199, giftName: 'Bonhomme', repeatCount: 1 }, createGiftTracker());
  assert.deepEqual({ coins: ev.coins, count: ev.count, giftName: ev.giftName }, { coins: 199, count: 1, giftName: 'Bonhomme' });
});

test('likes, abonnements et événements inconnus', () => {
  const g = createGiftTracker();
  assert.equal(normalize('like', { user: { userId: '3' }, likeCount: 15 }, g).likes, 15);
  assert.equal(normalize('follow', { user: { userId: '3' } }, g).kind, 'follow');
  assert.equal(normalize('social', { user: { userId: '3' }, displayType: 'pm_mt_msg_viewer_share' }, g).kind, 'share');
  assert.equal(normalize('roomUser', { user: { userId: '3' } }, g), null);
  assert.equal(normalize('chat', null, g), null);
});

test('les noms sont nettoyés, raccourcis et filtrés', () => {
  const names = { ...DEFAULTS.names };
  assert.equal(displayName({ id: '1', handle: 'h', nick: 'Super‮Long Pseudo Très Long' }, names), 'SuperLong Pseud…');
  assert.equal(displayName({ id: '1', handle: 'propre_42', nick: 'gros FDP' }, names), 'propre_42');
  assert.equal(displayName({ id: '1', handle: 'xxsexxx', nick: 'sexy' }, names), 'un spectateur');
  assert.equal(displayName({ id: '1', handle: 'a', nick: 'b' }, { ...names, hide: true }), 'un spectateur');
});
