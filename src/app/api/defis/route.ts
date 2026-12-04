import { errorResponse, json, readJson } from "@/lib/http";
import { createChallenge } from "@/lib/defis/service";

export async function POST(req: Request) {
  try {
    const c = await createChallenge(await readJson(req));
    return json({ id: c.id, adminToken: c.adminToken }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
