import { fetchIcs, normalizeCalendarUrl } from "@/lib/calendar/fetch-ics";
import { IcsError, parseIcsBusy } from "@/lib/calendar/ics";
import { adminTokenFrom, errorResponse, json, readJson } from "@/lib/http";
import {
  buildView,
  getEvent,
  importRange,
  removeParticipant,
  sourceLabelForUrl,
  upsertParticipant,
  type ParticipantInput,
} from "@/lib/planner/service";
import type { CalendarSource } from "@/lib/planner/types";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Crée / met à jour une réponse. Champs optionnels :
 * - calendarUrl : lien iCal (Google "adresse secrète", iCloud, Outlook…) lu une fois, jamais stocké
 * - icsText + fileName : contenu d'un fichier .ics importé
 */
export async function POST(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const admin = adminTokenFrom(req);
    const event = await getEvent(id);
    const body = await readJson(req);
    const range = importRange(event.settings);

    let source: Omit<CalendarSource, "id" | "syncedAt"> | undefined;
    if (typeof body.calendarUrl === "string" && body.calendarUrl.trim()) {
      const url = normalizeCalendarUrl(body.calendarUrl);
      const text = await fetchIcs(body.calendarUrl);
      source = { ...sourceLabelForUrl(url), busy: parseIcsBusy(text, range.start, range.end, event.settings.timezone) };
    } else if (typeof body.icsText === "string" && body.icsText.trim()) {
      const fileName = typeof body.fileName === "string" ? body.fileName.slice(0, 60) : "fichier .ics";
      if (!/BEGIN:VCALENDAR/i.test(body.icsText.slice(0, 2048))) {
        throw new IcsError("Ce fichier n'est pas un agenda .ics.");
      }
      source = {
        kind: "fichier",
        label: fileName,
        busy: parseIcsBusy(body.icsText, range.start, range.end, event.settings.timezone),
      };
    }

    const input: ParticipantInput = {
      participantId: typeof body.participantId === "string" ? body.participantId : undefined,
      token: typeof body.token === "string" ? body.token : undefined,
      name: typeof body.name === "string" ? body.name : undefined,
      importance: body.importance as ParticipantInput["importance"],
      marks: body.marks as ParticipantInput["marks"],
      claim: body.claim === true,
      removeSourceId: typeof body.removeSourceId === "string" ? body.removeSourceId : undefined,
    };
    const { participant, token } = await upsertParticipant(event, input, admin, source);
    const view = await buildView(event, admin);
    return json({
      participantId: participant.id,
      token,
      imported: source ? source.busy.length : null,
      sourceIds: participant.sources.map((s) => ({ id: s.id, kind: s.kind, label: s.label, syncedAt: s.syncedAt })),
      view,
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const admin = adminTokenFrom(req);
    const url = new URL(req.url);
    const event = await getEvent(id);
    await removeParticipant(event, url.searchParams.get("pid") ?? "", req.headers.get("x-participant-token"), admin);
    return json(await buildView(event, admin));
  } catch (err) {
    return errorResponse(err);
  }
}
