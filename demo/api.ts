/**
 * Fausse API de la démo : rejoue les routes /api/* de l'app avec les mêmes services,
 * mais en mémoire du navigateur (localStorage).
 */
import { writeParticipantFromBody } from "../src/lib/planner/participants";
import { buildView, createEvent, getEvent, removeParticipant, updateEvent } from "../src/lib/planner/service";
import { addEntry, adminAction, buildChallengeView, createChallenge, getChallenge } from "../src/lib/defis/service";
import { IcsError } from "../src/lib/calendar/ics";
import { boardAction, buildBoardView, createBoard, getBoard } from "../src/lib/famille/service";

function respond(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

function fail(err: unknown): Response {
  const status = (err as { status?: number })?.status;
  if (typeof status === "number" && status >= 400 && status < 500) return respond({ error: (err as Error).message }, status);
  if (err instanceof IcsError) return respond({ error: err.message }, 422);
  console.error(err);
  return respond({ error: "Oups, une erreur est survenue. Réessayez." }, 500);
}

function body(init?: RequestInit): Record<string, unknown> {
  if (typeof init?.body !== "string" || !init.body) return {};
  const data = JSON.parse(init.body);
  return data && typeof data === "object" && !Array.isArray(data) ? data : {};
}

function header(init: RequestInit | undefined, name: string): string | null {
  const h = new Headers(init?.headers);
  return h.get(name);
}

export async function handleApi(path: string, init?: RequestInit): Promise<Response> {
  try {
    const url = new URL(path, "https://tribu.example");
    const method = (init?.method ?? "GET").toUpperCase();
    const admin = header(init, "x-admin-token");
    const parts = url.pathname.split("/").filter(Boolean); // ["api", ...]

    if (parts[1] === "events") {
      if (parts.length === 2 && method === "POST") {
        const event = await createEvent(body(init));
        return respond({ id: event.id, adminToken: event.adminToken }, 201);
      }
      const event = await getEvent(parts[2] ?? "");
      if (parts.length === 3 && method === "GET") return respond(await buildView(event, admin));
      if (parts.length === 3 && method === "PATCH") {
        const next = await updateEvent(event, admin, body(init));
        return respond(await buildView(next, admin));
      }
      if (parts[3] === "participants" && method === "POST") {
        const { participant, token, imported } = await writeParticipantFromBody(event, body(init), admin);
        return respond({ participantId: participant.id, token, imported, view: await buildView(event, admin) });
      }
      if (parts[3] === "participants" && method === "DELETE") {
        await removeParticipant(event, url.searchParams.get("pid") ?? "", header(init, "x-participant-token"), admin);
        return respond(await buildView(event, admin));
      }
    }

    if (parts[1] === "defis") {
      if (parts.length === 2 && method === "POST") {
        const c = await createChallenge(body(init));
        return respond({ id: c.id, adminToken: c.adminToken }, 201);
      }
      const c = await getChallenge(parts[2] ?? "");
      if (parts.length === 3 && method === "GET") return respond(await buildChallengeView(c, admin));
      if (parts.length === 3 && method === "PATCH") {
        const next = await adminAction(c, admin, body(init));
        return respond(await buildChallengeView(next, admin));
      }
      if (parts[3] === "entries" && method === "POST") {
        const entry = await addEntry(c, body(init));
        return respond({ id: entry.id }, 201);
      }
    }

    if (parts[1] === "familles") {
      if (parts.length === 2 && method === "POST") {
        const b = await createBoard(body(init));
        return respond({ id: b.id, adminToken: b.adminToken }, 201);
      }
      const b = await getBoard(parts[2] ?? "");
      if (parts.length === 3 && method === "GET") return respond(await buildBoardView(b, admin));
      if (parts.length === 3 && method === "POST") {
        await boardAction(b, admin, body(init));
        return respond(await buildBoardView(await getBoard(b.id), admin));
      }
    }

    if (parts[1] === "google") {
      return respond({ error: "La connexion Google n'est pas disponible dans la démo." }, 501);
    }
    return respond({ error: "Introuvable" }, 404);
  } catch (err) {
    return fail(err);
  }
}
