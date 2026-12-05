import { errorResponse, json, readJson } from "@/lib/http";
import { createBoard } from "@/lib/famille/service";

export async function POST(req: Request) {
  try {
    const b = await createBoard(await readJson(req));
    return json({ id: b.id, adminToken: b.adminToken }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
