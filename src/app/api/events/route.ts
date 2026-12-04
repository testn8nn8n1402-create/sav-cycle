import { errorResponse, json, readJson } from "@/lib/http";
import { createEvent } from "@/lib/planner/service";

export async function POST(req: Request) {
  try {
    const event = await createEvent(await readJson(req));
    return json({ id: event.id, adminToken: event.adminToken }, 201);
  } catch (err) {
    return errorResponse(err);
  }
}
