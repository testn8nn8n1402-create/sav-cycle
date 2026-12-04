import { fetchIcs, normalizeCalendarUrl } from "../calendar/fetch-ics";
import { IcsError, parseIcsBusy } from "../calendar/ics";
import { importRange, sourceLabelForUrl, upsertParticipant, type ParticipantInput } from "./service";
import type { CalendarSource, StoredEvent, StoredParticipant } from "./types";

/**
 * Enregistre une réponse à partir du corps d'une requête :
 * - calendarUrl : lien iCal (Google "adresse secrète", iCloud, Outlook…) lu une fois, jamais stocké ;
 * - icsText + fileName : contenu d'un fichier .ics importé ;
 * - marks, name, importance, claim, removeSourceId : voir ParticipantInput.
 */
export async function writeParticipantFromBody(
  event: StoredEvent,
  body: Record<string, unknown>,
  adminToken: string | null,
): Promise<{ participant: StoredParticipant; token: string; imported: number | null }> {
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
  const { participant, token } = await upsertParticipant(event, input, adminToken, source);
  return { participant, token, imported: source ? source.busy.length : null };
}
