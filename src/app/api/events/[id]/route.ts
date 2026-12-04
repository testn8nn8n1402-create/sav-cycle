import { adminTokenFrom, errorResponse, json, readJson } from "@/lib/http";
import { buildView, getEvent, updateEvent } from "@/lib/planner/service";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const event = await getEvent(id);
    return json(await buildView(event, adminTokenFrom(req)));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const admin = adminTokenFrom(req);
    const event = await updateEvent(await getEvent(id), admin, await readJson(req));
    return json(await buildView(event, admin));
  } catch (err) {
    return errorResponse(err);
  }
}
