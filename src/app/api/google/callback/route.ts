import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  GOOGLE_COOKIE,
  exchangeGoogleCode,
  fetchGoogleFreeBusy,
  googleRedirectUri,
  revokeGoogleToken,
} from "@/lib/calendar/google";
import { safeEqual } from "@/lib/ids";
import { getEvent, importRange, upsertParticipant } from "@/lib/planner/service";

/** Retour de Google : on lit les plages occupées, on les enregistre, puis on révoque l'accès. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const raw = jar.get(GOOGLE_COOKIE)?.value;

  let pending: { nonce: string; eventId: string; participantId: string; token: string } | null = null;
  try {
    pending = raw ? JSON.parse(raw) : null;
  } catch {
    pending = null;
  }
  const back = (status: string) => {
    const res = NextResponse.redirect(
      new URL(pending ? `/e/${pending.eventId}/repondre?google=${status}` : "/", url.origin),
    );
    res.cookies.set(GOOGLE_COOKIE, "", { path: "/api/google", maxAge: 0 });
    return res;
  };

  if (!pending || !safeEqual(pending.nonce, url.searchParams.get("state"))) return back("expire");
  const code = url.searchParams.get("code");
  if (!code) return back("annule");

  let accessToken: string | null = null;
  try {
    const event = await getEvent(pending.eventId);
    accessToken = await exchangeGoogleCode(code, googleRedirectUri(url.origin));
    const range = importRange(event.settings);
    const busy = await fetchGoogleFreeBusy(accessToken, range.start, range.end);
    await upsertParticipant(
      event,
      { participantId: pending.participantId, token: pending.token },
      null,
      { kind: "google", label: "Google Agenda", busy },
    );
    return back("ok");
  } catch (err) {
    console.error("Google callback", err);
    return back("erreur");
  } finally {
    if (accessToken) await revokeGoogleToken(accessToken);
  }
}
