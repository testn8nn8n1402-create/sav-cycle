import { errorResponse, json, readJson } from "@/lib/http";
import { addEntry, getChallenge } from "@/lib/defis/service";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const entry = await addEntry(await getChallenge(id), await readJson(req));
    return json({ id: entry.id }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
