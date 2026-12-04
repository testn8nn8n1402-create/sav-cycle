import { buildEventIcs } from "@/lib/calendar/export";
import { isIsoDay } from "@/lib/dates";
import { errorResponse, json } from "@/lib/http";
import { getEvent } from "@/lib/planner/service";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const event = await getEvent(id);
    const date = new URL(req.url).searchParams.get("date") ?? event.chosenStartDate;
    if (!isIsoDay(date)) return json({ error: "Date manquante" }, 400);
    const origin = process.env.APP_URL?.replace(/\/$/, "") || new URL(req.url).origin;
    const details = `${event.description ? `${event.description}\n\n` : ""}Organisé avec Tribu : ${origin}/e/${event.id}`;
    const body = buildEventIcs(event.settings, date, `${event.id}-${date}`, details);
    return new Response(body, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="evenement-${date}.ics"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
