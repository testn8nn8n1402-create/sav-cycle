import { cookies } from "next/headers";
import { GOOGLE_COOKIE, buildGoogleAuthUrl, googleRedirectUri, isGoogleConfigured } from "@/lib/calendar/google";
import { errorResponse, json, readJson } from "@/lib/http";
import { newToken, safeEqual } from "@/lib/ids";
import { getEvent, listParticipants } from "@/lib/planner/service";

/** Prépare la connexion Google pour un participant et renvoie l'URL de consentement. */
export async function POST(req: Request) {
  try {
    if (!isGoogleConfigured()) return json({ error: "La connexion Google n'est pas configurée." }, 501);
    const body = await readJson(req);
    const eventId = String(body.eventId ?? "");
    const participantId = String(body.participantId ?? "");
    const token = String(body.token ?? "");
    const event = await getEvent(eventId);
    const participant = (await listParticipants(event.id)).find((p) => p.id === participantId);
    if (!participant || !safeEqual(participant.editToken, token)) {
      return json({ error: "Enregistrez d'abord votre prénom." }, 403);
    }
    const nonce = newToken();
    const origin = new URL(req.url).origin;
    (await cookies()).set(GOOGLE_COOKIE, JSON.stringify({ nonce, eventId, participantId, token }), {
      httpOnly: true,
      sameSite: "lax",
      secure: origin.startsWith("https://"),
      path: "/api/google",
      maxAge: 600,
    });
    return json({ url: buildGoogleAuthUrl(nonce, googleRedirectUri(origin)) });
  } catch (err) {
    return errorResponse(err);
  }
}
