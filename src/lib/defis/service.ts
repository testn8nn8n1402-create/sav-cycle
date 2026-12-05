import { randomInt } from "node:crypto";
import { isIsoDay, isValidTimeZone, todayIn } from "../dates";
import { newId, newToken, safeEqual } from "../ids";
import { deName } from "../text";
import { ForbiddenError, NotFoundError, ValidationError } from "../planner/service";
import { getStore } from "../store";
import { challengeDays, planAgenda } from "./agenda";
import { getFormat, type ChallengeFormat } from "./formats";
import type { ChallengeEntry, ChallengeView, PublicEntry, StoredChallenge } from "./types";

const MAX_ENTRIES = 200;
const challengeKey = (id: string) => `defi:${id}`;
const entriesKey = (id: string) => `defi:${id}:entries`;

function text(value: unknown, field: string, min: number, max: number): string {
  if (typeof value !== "string") throw new ValidationError(`${field} manquant`);
  const v = value.trim();
  if (v.length < min) throw new ValidationError(`${field} manquant`);
  if (v.length > max) throw new ValidationError(`${field} trop long (${max} caractères max)`);
  return v;
}

export function formatOf(challenge: StoredChallenge): ChallengeFormat {
  const format = getFormat(challenge.formatId);
  if (!format) throw new NotFoundError("Format de défi inconnu");
  return format;
}

export async function createChallenge(input: Record<string, unknown>): Promise<StoredChallenge> {
  const format = getFormat(String(input.formatId ?? ""));
  if (!format) throw new ValidationError("Choisissez un défi.");
  const creatorName = text(input.creatorName, "Votre prénom", 1, 40);
  if (!isIsoDay(input.startDate)) throw new ValidationError("Choisissez une date de début.");
  const days = Math.floor(Number(input.days ?? format.defaultDays));
  if (!Number.isFinite(days) || days < format.minDays || days > format.maxDays) {
    throw new ValidationError(`Ce défi dure entre ${format.minDays} et ${format.maxDays} jours.`);
  }
  const title =
    typeof input.title === "string" && input.title.trim()
      ? text(input.title, "Titre", 2, 80)
      : `${format.name} ${deName(creatorName)}`;
  const challenge: StoredChallenge = {
    id: newId(10),
    adminToken: newToken(),
    createdAt: new Date().toISOString(),
    formatId: format.id,
    creatorName,
    title,
    timezone: isValidTimeZone(input.timezone) ? input.timezone : "Europe/Paris",
    startDate: input.startDate,
    days,
    draws: {},
  };
  await getStore().setJSON(challengeKey(challenge.id), challenge);
  return challenge;
}

export async function getChallenge(id: string): Promise<StoredChallenge> {
  const c = await getStore().getJSON<StoredChallenge>(challengeKey(id));
  if (!c) throw new NotFoundError("Défi introuvable. Vérifiez le lien.");
  return c;
}

async function listEntries(id: string): Promise<ChallengeEntry[]> {
  return Object.values(await getStore().hGetAll<ChallengeEntry>(entriesKey(id)));
}

export function isChallengeAdmin(c: StoredChallenge, token: string | null): boolean {
  return safeEqual(c.adminToken, token);
}

/** Les surprises restent cachées (même au créateur) jusqu'à leur jour. */
function publicEntry(e: ChallengeEntry, day: string | null, format: ChallengeFormat, today: string): PublicEntry {
  const hidden = format.secret && (day === null || day > today);
  return { ...e, text: hidden ? null : e.text, hidden };
}

export async function buildChallengeView(c: StoredChallenge, adminToken: string | null): Promise<ChallengeView> {
  const format = formatOf(c);
  const entries = await listEntries(c.id);
  const days = challengeDays(c.startDate, c.days);
  const { byDay, reserve } = planAgenda(days, entries, format.maxPerDay);
  const today = todayIn(c.timezone);
  const { adminToken: _secret, ...challenge } = c;
  void _secret;
  return {
    challenge,
    agenda: days.map((day, i) => ({
      day,
      index: i + 1,
      entries: byDay[day].map((e) => publicEntry(e, day, format, today)),
      draw: c.draws[day] ?? null,
    })),
    reserve: reserve.map((e) => publicEntry(e, null, format, today)),
    entryCount: entries.length,
    today,
    isAdmin: isChallengeAdmin(c, adminToken),
  };
}

export async function addEntry(c: StoredChallenge, input: Record<string, unknown>): Promise<ChallengeEntry> {
  const format = formatOf(c);
  const existing = await listEntries(c.id);
  if (existing.length >= MAX_ENTRIES) throw new ValidationError("Ce défi a reçu le maximum de participations.");
  const days = challengeDays(c.startDate, c.days);
  const preferredDay = isIsoDay(input.preferredDay) && days.includes(input.preferredDay) ? input.preferredDay : null;
  if (format.maxPerDay === 1 && preferredDay) {
    const { byDay } = planAgenda(days, existing, format.maxPerDay);
    if (byDay[preferredDay].length >= 1) throw new ValidationError("Ce jour est déjà pris, choisissez-en un autre.");
  }
  const entry: ChallengeEntry = {
    id: newId(8),
    from: text(input.from, "Votre prénom", 1, 40),
    text:
      format.mode === "tirage"
        ? typeof input.text === "string"
          ? input.text.trim().slice(0, 200)
          : ""
        : text(input.text, format.askLabel, 3, 280),
    practical: typeof input.practical === "string" ? input.practical.trim().slice(0, 160) : "",
    preferredDay,
    assignedDay: null,
    done: false,
    createdAt: new Date().toISOString(),
  };
  await getStore().hSet(entriesKey(c.id), entry.id, entry);
  return entry;
}

/** Actions du créateur : déplacer, supprimer, cocher une demande, tirer au sort. */
export async function adminAction(
  c: StoredChallenge,
  adminToken: string | null,
  input: Record<string, unknown>,
): Promise<StoredChallenge> {
  if (!isChallengeAdmin(c, adminToken)) throw new ForbiddenError("Seul le créateur du défi peut faire ça.");
  const store = getStore();
  const days = challengeDays(c.startDate, c.days);
  const action = String(input.action ?? "");

  if (action === "draw") {
    const format = formatOf(c);
    const day = String(input.day ?? "");
    if (!days.includes(day)) throw new ValidationError("Jour invalide");
    const entries = await listEntries(c.id);
    if (entries.length === 0) throw new ValidationError("Personne n'est encore inscrit dans la roue !");
    const alreadyDrawn = new Set(Object.entries(c.draws).filter(([d]) => d !== day).map(([, v]) => v.entryId));
    const pool = entries.filter((e) => !alreadyDrawn.has(e.id));
    const pick = (pool.length ? pool : entries)[randomInt(pool.length ? pool.length : entries.length)];
    const missions = format.missions ?? ["passer la journée ensemble"];
    const usedMissions = new Set(Object.values(c.draws).map((d) => d.mission));
    const freshMissions = missions.filter((m) => !usedMissions.has(m));
    const mission = pick.text || (freshMissions.length ? freshMissions : missions)[randomInt((freshMissions.length ? freshMissions : missions).length)];
    const next = { ...c, draws: { ...c.draws, [day]: { entryId: pick.id, from: pick.from, mission, at: new Date().toISOString() } } };
    await store.setJSON(challengeKey(c.id), next);
    return next;
  }

  if (action === "undraw") {
    const day = String(input.day ?? "");
    const draws = { ...c.draws };
    delete draws[day];
    const next = { ...c, draws };
    await store.setJSON(challengeKey(c.id), next);
    return next;
  }

  const entryId = String(input.entryId ?? "");
  const entry = await store.hGet<ChallengeEntry>(entriesKey(c.id), entryId);
  if (!entry) throw new NotFoundError("Demande introuvable");

  if (action === "delete") {
    await store.hDel(entriesKey(c.id), entryId);
  } else if (action === "move") {
    const day = input.day;
    const assignedDay = day === "reserve" ? "reserve" : typeof day === "string" && days.includes(day) ? day : null;
    await store.hSet(entriesKey(c.id), entryId, { ...entry, assignedDay });
  } else if (action === "done") {
    await store.hSet(entriesKey(c.id), entryId, { ...entry, done: input.done !== false });
  } else {
    throw new ValidationError("Action inconnue");
  }
  return c;
}
