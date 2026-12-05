import { isValidTimeZone, todayIn } from "../dates";
import { deName } from "../text";
import { newId, newToken, safeEqual } from "../ids";
import { ForbiddenError, NotFoundError, ValidationError } from "../planner/service";
import { getStore } from "../store";
import { ALL_PACK_IDS, getFamilyChallenge, getPack } from "./challenges";
import { dailyPicks, leaderboard, streak } from "./logic";
import type { BoardView, Completion, Idea, Member, StoredBoard } from "./types";

const MAX_IDEAS = 200;
const MAX_MEMBERS = 60;
const boardKey = (id: string) => `famille:${id}`;
const doneKey = (id: string) => `famille:${id}:done`;
const ideasKey = (id: string) => `famille:${id}:ideas`;
const membersKey = (id: string) => `famille:${id}:members`;

export const IDEA_PREFIX = "idee:";

function text(value: unknown, field: string, min: number, max: number): string {
  if (typeof value !== "string") throw new ValidationError(`${field} manquant`);
  const v = value.trim().replace(/\s+/g, " ");
  if (v.length < min) throw new ValidationError(`${field} manquant`);
  if (v.length > max) throw new ValidationError(`${field} trop long (${max} caractères max)`);
  return v;
}

function packIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [...ALL_PACK_IDS];
  const ids = [...new Set(value.filter((v): v is string => typeof v === "string" && getPack(v) !== null))];
  if (ids.length === 0) throw new ValidationError("Choisissez au moins un thème de défis.");
  return ids;
}

export async function createBoard(input: Record<string, unknown>): Promise<StoredBoard> {
  const creatorName = text(input.creatorName, "Votre prénom", 1, 40);
  const familyName =
    typeof input.familyName === "string" && input.familyName.trim()
      ? text(input.familyName, "Nom de la famille", 2, 60)
      : `La famille ${deName(creatorName)}`;
  const board: StoredBoard = {
    id: newId(10),
    adminToken: newToken(),
    createdAt: new Date().toISOString(),
    familyName,
    creatorName,
    timezone: isValidTimeZone(input.timezone) ? input.timezone : "Europe/Paris",
    packIds: packIds(input.packIds),
  };
  const store = getStore();
  await store.setJSON(boardKey(board.id), board);
  await store.hSet(membersKey(board.id), creatorName.toLowerCase(), { name: creatorName, joinedAt: board.createdAt });
  return board;
}

export async function getBoard(id: string): Promise<StoredBoard> {
  const b = await getStore().getJSON<StoredBoard>(boardKey(id));
  if (!b) throw new NotFoundError("Carnet de défis introuvable. Vérifiez le lien.");
  return b;
}

export function isBoardAdmin(b: StoredBoard, token: string | null): boolean {
  return safeEqual(b.adminToken, token);
}

export async function buildBoardView(b: StoredBoard, adminToken: string | null): Promise<BoardView> {
  const store = getStore();
  const [completions, ideasMap, membersMap] = await Promise.all([
    store.hGetAll<Completion>(doneKey(b.id)),
    store.hGetAll<Idea>(ideasKey(b.id)),
    store.hGetAll<Member>(membersKey(b.id)),
  ]);
  const today = todayIn(b.timezone);
  const candidates = b.packIds.flatMap((p) => getPack(p)?.challenges.map((c) => c.id) ?? []);
  const all = Object.values(completions);
  const { adminToken: _secret, ...board } = b;
  void _secret;
  return {
    board,
    today,
    daily: dailyPicks(b.id, today, candidates, completions),
    completions,
    ideas: Object.values(ideasMap).sort((x, y) => y.createdAt.localeCompare(x.createdAt)),
    members: Object.values(membersMap)
      .sort((x, y) => x.joinedAt.localeCompare(y.joinedAt))
      .map((m) => m.name),
    streak: streak(
      all.map((c) => c.day),
      today,
    ),
    doneToday: all.some((c) => c.day === today),
    total: all.length,
    leaderboard: leaderboard(all),
    isAdmin: isBoardAdmin(b, adminToken),
  };
}

async function addMember(boardId: string, name: string) {
  const store = getStore();
  const key = name.toLowerCase();
  if (await store.hGet<Member>(membersKey(boardId), key)) return;
  const members = await store.hGetAll<Member>(membersKey(boardId));
  if (Object.keys(members).length >= MAX_MEMBERS) return;
  await store.hSet(membersKey(boardId), key, { name, joinedAt: new Date().toISOString() });
}

/**
 * Actions de la famille. Le lien suffit (comme un groupe WhatsApp) : tout le monde peut cocher un défi,
 * l'annuler ou en proposer. Seul le créateur peut supprimer une proposition ou changer les thèmes.
 */
export async function boardAction(b: StoredBoard, adminToken: string | null, input: Record<string, unknown>): Promise<void> {
  const store = getStore();
  const action = String(input.action ?? "");

  if (action === "join") {
    await addMember(b.id, text(input.name, "Votre prénom", 1, 40));
    return;
  }

  if (action === "done" || action === "undo") {
    const challengeId = String(input.challengeId ?? "");
    if (challengeId.startsWith(IDEA_PREFIX)) {
      if (!(await store.hGet<Idea>(ideasKey(b.id), challengeId.slice(IDEA_PREFIX.length)))) throw new NotFoundError("Défi introuvable");
    } else {
      const c = getFamilyChallenge(challengeId);
      if (!c || !b.packIds.includes(c.packId)) throw new NotFoundError("Défi introuvable");
    }
    if (action === "undo") {
      await store.hDel(doneKey(b.id), challengeId);
      return;
    }
    const by = Array.isArray(input.by) ? input.by : [];
    const names = [...new Set(by.filter((n): n is string => typeof n === "string").map((n) => n.trim().replace(/\s+/g, " ")).filter(Boolean))]
      .map((n) => text(n, "Prénom", 1, 40))
      .slice(0, 20);
    if (names.length === 0) throw new ValidationError("Dites qui a fait le défi.");
    for (const n of names) await addMember(b.id, n);
    await store.hSet(doneKey(b.id), challengeId, {
      challengeId,
      by: names,
      day: todayIn(b.timezone),
      at: new Date().toISOString(),
    });
    return;
  }

  if (action === "propose") {
    const ideas = await store.hGetAll<Idea>(ideasKey(b.id));
    if (Object.keys(ideas).length >= MAX_IDEAS) throw new ValidationError("Trop de propositions pour ce carnet.");
    const from = text(input.from, "Votre prénom", 1, 40);
    const to = typeof input.to === "string" && input.to.trim() ? text(input.to, "Pour qui", 1, 40) : null;
    const idea: Idea = { id: newId(8), from, to, text: text(input.text, "Le défi", 3, 200), createdAt: new Date().toISOString() };
    await addMember(b.id, from);
    await store.hSet(ideasKey(b.id), idea.id, idea);
    return;
  }

  if (!isBoardAdmin(b, adminToken)) throw new ForbiddenError("Seul le créateur du carnet peut faire ça.");

  if (action === "delete-idea") {
    const ideaId = String(input.ideaId ?? "");
    await store.hDel(ideasKey(b.id), ideaId);
    await store.hDel(doneKey(b.id), IDEA_PREFIX + ideaId);
    return;
  }
  if (action === "packs") {
    await store.setJSON(boardKey(b.id), { ...b, packIds: packIds(input.packIds) });
    return;
  }
  throw new ValidationError("Action inconnue");
}
