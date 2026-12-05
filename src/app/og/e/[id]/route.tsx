import { formatWindow } from "@/lib/dates";
import { calendarPicture, renderCard } from "@/lib/og";
import { buildView, getEvent } from "@/lib/planner/service";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const event = await getEvent(id);
    const view = await buildView(event, null);
    const s = event.settings;
    const chosen = event.chosenStartDate;
    const responded = view.participants.some((p) => p.responded);
    const best = responded ? view.result.best?.startDate ?? null : null;
    return renderCard({
      title: s.title,
      line: chosen
        ? "C'est décidé ! Ajoutez la date à votre agenda."
        : `${event.organizerName} cherche le jour où tout le monde peut venir, ${formatWindow(s.windowStart, s.windowEnd)}.`,
      action: chosen ? "Voir la date" : "Cocher mes jours libres",
      picture: calendarPicture({ start: s.windowStart, end: s.windowEnd, circled: chosen ?? best }),
    });
  } catch {
    return renderCard({
      title: "On se voit quand ?",
      line: "Chacun coche ses jours libres, Tribu trouve le jour où tout le monde est là.",
      action: "Ouvrir Tribu",
      picture: calendarPicture({ start: "2026-12-14", end: "2027-01-03", circled: "2026-12-26" }),
    });
  }
}
