import { adminTokenFrom, errorResponse, json, readJson } from "@/lib/http";
import { writeParticipantFromBody } from "@/lib/planner/participants";
import { buildView, getEvent, removeParticipant } from "@/lib/planner/service";

type Ctx = { params: Promise<{ id: string }> };

/** Crée / met à jour une réponse (agenda par lien ou fichier, jours cochés…). */
export async function POST(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const admin = adminTokenFrom(req);
    const event = await getEvent(id);
    const { participant, token, imported } = await writeParticipantFromBody(event, await readJson(req), admin);
    return json({ participantId: participant.id, token, imported, view: await buildView(event, admin) });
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
