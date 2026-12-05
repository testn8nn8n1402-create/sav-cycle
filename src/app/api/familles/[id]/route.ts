import { adminTokenFrom, errorResponse, json, readJson } from "@/lib/http";
import { boardAction, buildBoardView, getBoard } from "@/lib/famille/service";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    return json(await buildBoardView(await getBoard(id), adminTokenFrom(req)));
  } catch (err) {
    return errorResponse(err);
  }
}

/** Cocher / décocher un défi, rejoindre le carnet, proposer un défi… */
export async function POST(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const admin = adminTokenFrom(req);
    await boardAction(await getBoard(id), admin, await readJson(req));
    return json(await buildBoardView(await getBoard(id), admin));
  } catch (err) {
    return errorResponse(err);
  }
}
