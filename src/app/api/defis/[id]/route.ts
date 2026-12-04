import { adminTokenFrom, errorResponse, json, readJson } from "@/lib/http";
import { adminAction, buildChallengeView, getChallenge } from "@/lib/defis/service";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    return json(await buildChallengeView(await getChallenge(id), adminTokenFrom(req)));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const admin = adminTokenFrom(req);
    const updated = await adminAction(await getChallenge(id), admin, await readJson(req));
    return json(await buildChallengeView(updated, admin));
  } catch (err) {
    return errorResponse(err);
  }
}
