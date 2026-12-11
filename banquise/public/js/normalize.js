// Transforme les événements TikTok LIVE en un format interne unique.
// Accepte le format imbriqué de TikTok-Live-Connector v2 (data.user.uniqueId, data.giftDetails…)
// et le format à plat de la v1 / TikFinity (data.uniqueId, data.diamondCount…).
// Ce fichier tourne aussi bien dans le navigateur que dans Node (server.js).

/** @typedef {{id:string, handle:string, nick:string, avatar:string}} Viewer */
/** @typedef {{kind:'join'|'chat'|'gift'|'like'|'follow'|'share', user:Viewer, text?:string, coins?:number, count?:number, giftName?:string, likes?:number}} LiveEvent */

const CONTROL = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g;

export function userFrom(d) {
  const u = (d && typeof d.user === 'object' && d.user) || d || {};
  const handle = str(u.uniqueId ?? u.displayId ?? u.username);
  const nick = str(u.nickname ?? u.nickName ?? handle);
  const id = str(u.userId ?? u.id ?? u.secUid) || handle || nick;
  const pic = u.profilePicture || u.profilePictureMedium || u.avatarThumb || {};
  const url = str(u.profilePictureUrl ?? pic.url?.[0] ?? pic.urls?.[0] ?? pic.urlList?.[0] ?? pic.url_list?.[0]);
  return { id, handle, nick, avatar: /^https:\/\/[^\s"'<>]+$/.test(url) ? url : '' };
}

/** Nom affichable : nettoyé, raccourci, et remplacé si un mot interdit y figure. */
export function displayName(user, names) {
  if (names.hide) return 'un spectateur';
  const pick = names.source === 'handle' ? user.handle || user.nick : user.nick || user.handle;
  const candidates = [pick, user.handle].map(clean).filter(Boolean);
  for (const name of candidates) {
    const low = name.toLowerCase();
    if (!names.blocklist.some((w) => low.includes(w))) return cut(name, names.max);
  }
  return 'un spectateur';
}

/**
 * Les cadeaux « en série » (Rose envoyée 30 fois d'affilée) arrivent en plusieurs messages
 * avec un repeatCount croissant. Le suivi renvoie seulement ce qui est nouveau.
 */
export function createGiftTracker(now = () => Date.now()) {
  const last = new Map();
  return function take(d, user) {
    const details = d.giftDetails || d.gift || d.extendedGiftInfo || {};
    const giftId = str(d.giftId ?? details.id ?? details.giftId);
    const repeat = Math.max(1, num(d.repeatCount ?? d.comboCount, 1));
    const type = num(details.giftType ?? details.type ?? d.giftType, 0);
    const end = Boolean(num(d.repeatEnd, 0));
    if (type !== 1) return repeat;

    const key = `${user.id}:${giftId}:${str(d.groupId)}`;
    const t = now();
    for (const [k, v] of last) if (t - v.at > 60_000) last.delete(k);
    const prev = last.get(key)?.count ?? 0;
    const delta = Math.max(0, repeat - prev);
    if (end) last.delete(key);
    else last.set(key, { count: Math.max(prev, repeat), at: t });
    return delta;
  };
}

/**
 * @param {string} type nom d'événement (chat, gift, like, follow, share, social…)
 * @param {any} d données brutes
 * @param {(d:any, u:Viewer)=>number} gifts suivi des séries de cadeaux
 * @returns {LiveEvent|null}
 */
export function normalize(type, d, gifts) {
  if (!d || typeof d !== 'object') return null;
  const user = userFrom(d);
  if (!user.id) return null;

  switch (type) {
    case 'member':
    case 'join':
      return { kind: 'join', user };
    case 'chat':
    case 'comment':
      return { kind: 'chat', user, text: cut(clean(str(d.comment ?? d.content ?? d.text)), 120) };
    case 'like':
      return { kind: 'like', user, likes: Math.max(1, num(d.likeCount ?? d.count, 1)) };
    case 'follow':
      return { kind: 'follow', user };
    case 'share':
      return { kind: 'share', user };
    case 'social': {
      const label = str(d.displayType ?? d.label ?? d.common?.displayText?.key).toLowerCase();
      if (label.includes('follow')) return { kind: 'follow', user };
      if (label.includes('share')) return { kind: 'share', user };
      return null;
    }
    case 'gift': {
      const count = gifts(d, user);
      if (count <= 0) return null;
      const details = d.giftDetails || d.gift || d.extendedGiftInfo || {};
      const coins = Math.max(1, num(details.diamondCount ?? details.diamond_count ?? d.diamondCount, 1));
      const giftName = cut(clean(str(details.giftName ?? details.name ?? d.giftName)) || 'Cadeau', 24);
      return { kind: 'gift', user, coins, count, giftName };
    }
    default:
      return null;
  }
}

function str(v) { return v == null ? '' : String(v); }
function num(v, fallback) { const n = Number(v); return Number.isFinite(n) ? n : fallback; }
function clean(s) { return str(s).replace(CONTROL, '').replace(/\s+/g, ' ').trim(); }
function cut(s, max) { const chars = Array.from(s); return chars.length > max ? chars.slice(0, max - 1).join('') + '…' : s; }
