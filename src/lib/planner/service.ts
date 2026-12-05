import { addDays, daysBetween, isHhMm, isIsoDay, isValidTimeZone, zonedTimeToUtcMs } from "../dates";
import { newId, newToken, safeEqual } from "../ids";
import { getStore } from "../store";
import { dayStatuses, findBestDates } from "../scheduler/engine";
import {
  SLOT_PRESETS,
  type BusyInterval,
  type DayMark,
  type EventSettings,
  type Importance,
  type SlotSpec,
} from "../scheduler/types";
import { isGoogleConfigured } from "../calendar/google";
import type {
  CalendarSource,
  EventView,
  PublicParticipant,
  SourceKind,
  StoredEvent,
  StoredParticipant,
} from "./types";

export class ValidationError extends Error {
  status = 400;
}
export class NotFoundError extends Error {
  status = 404;
}
export class ForbiddenError extends Error {
  status = 403;
}

const MAX_WINDOW_DAYS = 92;
const MAX_PARTICIPANTS = 80;
const IMPORTANCES: Importance[] = ["indispensable", "important", "bonus"];
const MARKS: DayMark[] = ["off", "yes", "maybe", "ideal"];

const eventKey = (id: string) => `event:${id}`;
const peopleKey = (id: string) => `event:${id}:people`;

function str(value: unknown, field: string, min: number, max: number): string {
  if (typeof value !== "string") throw new ValidationError(`${field} manquant`);
  const v = value.trim().replace(/\s+/g, " ");
  if (v.length < min) throw new ValidationError(`${field} trop court`);
  if (v.length > max) throw new ValidationError(`${field} trop long (${max} caractères max)`);
  return v;
}

function optionalStr(value: unknown, max: number): string {
  if (value == null || value === "") return "";
  if (typeof value !== "string") throw new ValidationError("Texte invalide");
  return value.trim().slice(0, max);
}

function importance(value: unknown, fallback: Importance = "important"): Importance {
  return IMPORTANCES.includes(value as Importance) ? (value as Importance) : fallback;
}

function dayList(value: unknown, start: string, end: string, field: string): string[] {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 120) throw new ValidationError(`${field} invalide`);
  const out = new Set<string>();
  for (const d of value) {
    if (!isIsoDay(d)) throw new ValidationError(`${field} : date invalide`);
    if (d >= start && d <= end) out.add(d);
  }
  return [...out].sort();
}

export function parseSettings(input: Record<string, unknown>): EventSettings {
  const title = str(input.title, "Le nom de l'événement", 2, 80);
  const timezone = isValidTimeZone(input.timezone) ? input.timezone : "Europe/Paris";
  if (!isIsoDay(input.windowStart) || !isIsoDay(input.windowEnd)) {
    throw new ValidationError("Choisissez une période (date de début et de fin).");
  }
  const windowStart = input.windowStart;
  const windowEnd = input.windowEnd;
  const span = daysBetween(windowStart, windowEnd) + 1;
  if (span < 1) throw new ValidationError("La date de fin doit être après la date de début.");
  if (span > MAX_WINDOW_DAYS) throw new ValidationError(`La période ne peut pas dépasser ${MAX_WINDOW_DAYS} jours.`);

  const rawSlot = (input.slot ?? {}) as Record<string, unknown>;
  let slot: SlotSpec;
  if (rawSlot.kind === "custom") {
    if (!isHhMm(rawSlot.start) || !isHhMm(rawSlot.end) || rawSlot.start === rawSlot.end) {
      throw new ValidationError("Horaires personnalisés invalides.");
    }
    slot = { kind: "custom", start: rawSlot.start, end: rawSlot.end };
  } else {
    const preset = SLOT_PRESETS[(rawSlot.kind as keyof typeof SLOT_PRESETS) ?? "journee"] ?? SLOT_PRESETS.journee;
    slot = { kind: preset.kind, start: preset.start, end: preset.end };
  }

  const durationDays = Math.floor(Number(input.durationDays ?? 1));
  if (!Number.isFinite(durationDays) || durationDays < 1 || durationDays > 7) {
    throw new ValidationError("La durée doit être entre 1 et 7 jours.");
  }
  if (durationDays > span) throw new ValidationError("La période est plus courte que la durée de l'événement.");

  const preferredWeekdays = Array.isArray(input.preferredWeekdays)
    ? [...new Set(input.preferredWeekdays.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
    : [];

  return {
    title,
    timezone,
    windowStart,
    windowEnd,
    slot,
    durationDays,
    preferredWeekdays,
    idealDates: dayList(input.idealDates, windowStart, windowEnd, "Dates idéales"),
    excludedDates: dayList(input.excludedDates, windowStart, windowEnd, "Dates exclues"),
  };
}

function parseMarks(value: unknown, settings: EventSettings): Record<string, DayMark> {
  if (value == null) return {};
  if (typeof value !== "object" || Array.isArray(value)) throw new ValidationError("Disponibilités invalides");
  const out: Record<string, DayMark> = {};
  for (const [day, mark] of Object.entries(value as Record<string, unknown>)) {
    if (!isIsoDay(day) || !MARKS.includes(mark as DayMark)) continue;
    if (day < settings.windowStart || day > settings.windowEnd) continue;
    out[day] = mark as DayMark;
  }
  return out;
}

/** Période à lire dans les agendas : la fenêtre + une marge d'un jour de chaque côté. */
export function importRange(settings: EventSettings): { start: number; end: number } {
  return {
    start: zonedTimeToUtcMs(addDays(settings.windowStart, -1), "00:00", settings.timezone),
    end: zonedTimeToUtcMs(addDays(settings.windowEnd, 2), "00:00", settings.timezone),
  };
}

export async function createEvent(input: Record<string, unknown>): Promise<StoredEvent> {
  const settings = parseSettings(input);
  const now = new Date().toISOString();
  const event: StoredEvent = {
    id: newId(10),
    adminToken: newToken(),
    createdAt: now,
    organizerName: str(input.organizerName, "Votre prénom", 1, 40),
    description: optionalStr(input.description, 500),
    settings,
    chosenStartDate: null,
  };
  const store = getStore();
  await store.setJSON(eventKey(event.id), event);

  const invited = Array.isArray(input.participants) ? input.participants.slice(0, MAX_PARTICIPANTS) : [];
  for (const raw of invited) {
    const r = (raw ?? {}) as Record<string, unknown>;
    if (typeof r.name !== "string" || !r.name.trim()) continue;
    const p = newParticipant(str(r.name, "Prénom", 1, 40), importance(r.importance), "organizer");
    await store.hSet(peopleKey(event.id), p.id, p);
  }
  return event;
}

function newParticipant(name: string, imp: Importance, addedBy: "self" | "organizer"): StoredParticipant {
  const now = new Date().toISOString();
  return {
    id: newId(8),
    editToken: newToken(),
    name,
    importance: imp,
    marks: {},
    sources: [],
    responded: false,
    addedBy,
    createdAt: now,
    updatedAt: now,
  };
}

export async function getEvent(id: string): Promise<StoredEvent> {
  const event = await getStore().getJSON<StoredEvent>(eventKey(id));
  if (!event) throw new NotFoundError("Événement introuvable. Vérifiez le lien.");
  return event;
}

export async function listParticipants(eventId: string): Promise<StoredParticipant[]> {
  const all = await getStore().hGetAll<StoredParticipant>(peopleKey(eventId));
  return Object.values(all).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function isAdmin(event: StoredEvent, token: string | null | undefined): boolean {
  return safeEqual(event.adminToken, token);
}

function busyOf(p: StoredParticipant): BusyInterval[] {
  return p.sources.flatMap((s) => s.busy);
}

export async function buildView(event: StoredEvent, adminToken: string | null): Promise<EventView> {
  const stored = await listParticipants(event.id);
  const availability = stored.map((p) => ({
    id: p.id,
    name: p.name,
    importance: p.importance,
    busy: busyOf(p),
    marks: p.marks,
    responded: p.responded,
  }));
  const result = findBestDates(event.settings, availability);
  const participants: PublicParticipant[] = stored.map((p, i) => ({
    id: p.id,
    name: p.name,
    importance: p.importance,
    responded: p.responded,
    addedBy: p.addedBy,
    sources: p.sources.map((s) => ({ id: s.id, kind: s.kind, label: s.label, syncedAt: s.syncedAt })),
    marks: p.marks,
    days: dayStatuses(event.settings, availability[i]),
  }));
  const { adminToken: _secret, ...publicEvent } = event;
  void _secret;
  return {
    event: publicEvent,
    participants,
    result,
    isAdmin: isAdmin(event, adminToken),
    googleEnabled: isGoogleConfigured(),
  };
}

export async function updateEvent(
  event: StoredEvent,
  adminToken: string | null,
  input: Record<string, unknown>,
): Promise<StoredEvent> {
  if (!isAdmin(event, adminToken)) throw new ForbiddenError("Seul l'organisateur peut modifier l'événement.");
  const next: StoredEvent = { ...event };
  if ("chosenStartDate" in input) {
    const d = input.chosenStartDate;
    if (d !== null && (!isIsoDay(d) || d < event.settings.windowStart || d > event.settings.windowEnd)) {
      throw new ValidationError("Date choisie invalide");
    }
    next.chosenStartDate = d as string | null;
  }
  if (input.settings && typeof input.settings === "object") {
    next.settings = parseSettings({ ...event.settings, ...(input.settings as Record<string, unknown>) });
    if (next.chosenStartDate && (next.chosenStartDate < next.settings.windowStart || next.chosenStartDate > next.settings.windowEnd)) {
      next.chosenStartDate = null;
    }
  }
  if (typeof input.description === "string") next.description = optionalStr(input.description, 500);
  await getStore().setJSON(eventKey(event.id), next);
  return next;
}

export interface ParticipantInput {
  participantId?: string;
  token?: string;
  name?: string;
  importance?: Importance;
  marks?: Record<string, DayMark>;
  /** Réclamer une place créée par l'organisateur (ex. "Mamie") */
  claim?: boolean;
  removeSourceId?: string;
}

export interface ParticipantWriteResult {
  participant: StoredParticipant;
  token: string;
}

/**
 * Crée ou met à jour une réponse.
 * Droits : le jeton de la personne, ou le jeton organisateur.
 * Une place ajoutée par l'organisateur et encore vide peut être réclamée par n'importe qui avec le lien.
 */
export async function upsertParticipant(
  event: StoredEvent,
  input: ParticipantInput,
  adminToken: string | null,
  extraSource?: Omit<CalendarSource, "id" | "syncedAt">,
): Promise<ParticipantWriteResult> {
  const store = getStore();
  const admin = isAdmin(event, adminToken);
  let p: StoredParticipant | null = null;

  if (input.participantId) {
    p = await store.hGet<StoredParticipant>(peopleKey(event.id), input.participantId);
    if (!p) throw new NotFoundError("Participant introuvable");
    const ownsIt = safeEqual(p.editToken, input.token);
    const canClaim = input.claim && !p.responded && p.addedBy === "organizer";
    if (!ownsIt && !admin && !canClaim) throw new ForbiddenError("Vous ne pouvez pas modifier la réponse de quelqu'un d'autre.");
    if (canClaim && !ownsIt && !admin) {
      p = { ...p, editToken: newToken(), addedBy: "self" };
    }
  } else {
    const existing = await listParticipants(event.id);
    if (existing.length >= MAX_PARTICIPANTS) throw new ValidationError("Nombre maximum de participants atteint.");
    const name = str(input.name, "Prénom", 1, 40);
    p = newParticipant(name, admin ? importance(input.importance) : "important", admin ? "organizer" : "self");
  }

  const next: StoredParticipant = { ...p, updatedAt: new Date().toISOString() };
  if (input.name !== undefined) next.name = str(input.name, "Prénom", 1, 40);
  if (admin && input.importance !== undefined) next.importance = importance(input.importance, next.importance);
  if (input.marks !== undefined) {
    next.marks = parseMarks(input.marks, event.settings);
    next.responded = true;
  }
  if (input.removeSourceId) next.sources = next.sources.filter((s) => s.id !== input.removeSourceId);
  if (extraSource) {
    const source: CalendarSource = { ...extraSource, id: newId(6), syncedAt: new Date().toISOString() };
    next.sources = [...next.sources.filter((s) => !(s.kind === source.kind && s.label === source.label)), source].slice(-5);
    next.responded = true;
  }

  await store.hSet(peopleKey(event.id), next.id, next);
  return { participant: next, token: next.editToken };
}

export async function removeParticipant(
  event: StoredEvent,
  participantId: string,
  token: string | null,
  adminToken: string | null,
): Promise<void> {
  const store = getStore();
  const p = await store.hGet<StoredParticipant>(peopleKey(event.id), participantId);
  if (!p) return;
  if (!isAdmin(event, adminToken) && !safeEqual(p.editToken, token)) {
    throw new ForbiddenError("Vous ne pouvez pas retirer cette personne.");
  }
  await store.hDel(peopleKey(event.id), participantId);
}

export function sourceLabelForUrl(url: URL): { kind: SourceKind; label: string } {
  const host = url.hostname.replace(/^www\./, "");
  if (host.endsWith("google.com")) return { kind: "lien", label: "Google Agenda (lien iCal)" };
  if (host.endsWith("icloud.com")) return { kind: "lien", label: "Apple iCloud" };
  if (host.includes("outlook") || host.includes("office365") || host.includes("live.com")) {
    return { kind: "lien", label: "Outlook" };
  }
  return { kind: "lien", label: host };
}
