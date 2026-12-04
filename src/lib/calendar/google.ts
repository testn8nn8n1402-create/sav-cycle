import type { BusyInterval } from "../scheduler/types";

/** Cookie temporaire (10 min) qui relie le retour de Google au bon participant. */
export const GOOGLE_COOKIE = "tribu_google";

/**
 * Connexion "1 clic" à Google Agenda via OAuth.
 * On ne demande que le droit de voir les plages occupées (scope calendar.freebusy) :
 * l'app ne voit jamais le contenu des rendez-vous. Le jeton est révoqué juste après la lecture.
 */
export const GOOGLE_FREEBUSY_SCOPE = "https://www.googleapis.com/auth/calendar.freebusy";

export function isGoogleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function googleRedirectUri(origin: string): string {
  return `${process.env.APP_URL?.replace(/\/$/, "") || origin}/api/google/callback`;
}

export function buildGoogleAuthUrl(state: string, redirectUri: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GOOGLE_FREEBUSY_SCOPE,
    access_type: "online",
    include_granted_scopes: "false",
    prompt: "select_account",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export async function exchangeGoogleCode(code: string, redirectUri: string): Promise<string> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Échange du code Google refusé (${res.status})`);
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) throw new Error("Google n'a pas renvoyé de jeton");
  return data.access_token;
}

interface FreeBusyResponse {
  calendars?: Record<string, { busy?: { start: string; end: string }[]; errors?: { reason: string }[] }>;
}

export function parseFreeBusy(data: FreeBusyResponse): BusyInterval[] {
  const primary = data.calendars?.primary;
  if (!primary) throw new Error("Réponse Google inattendue");
  if (primary.errors?.length) throw new Error(`Google Agenda : ${primary.errors.map((e) => e.reason).join(", ")}`);
  return (primary.busy ?? [])
    .map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) }))
    .filter((b) => Number.isFinite(b.start) && Number.isFinite(b.end) && b.end > b.start);
}

export async function fetchGoogleFreeBusy(
  accessToken: string,
  timeMin: number,
  timeMax: number,
): Promise<BusyInterval[]> {
  const res = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      timeMin: new Date(timeMin).toISOString(),
      timeMax: new Date(timeMax).toISOString(),
      items: [{ id: "primary" }],
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Lecture des disponibilités Google refusée (${res.status})`);
  return parseFreeBusy((await res.json()) as FreeBusyResponse);
}

export async function revokeGoogleToken(accessToken: string): Promise<void> {
  await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(accessToken)}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    cache: "no-store",
  }).catch(() => undefined);
}
