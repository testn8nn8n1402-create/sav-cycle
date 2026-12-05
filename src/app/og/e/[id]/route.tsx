import { formatDayLong, formatWindow } from "@/lib/dates";
import { capitalize } from "@/lib/scheduler/engine";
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
    const bestCandidate = responded ? view.result.best : null;
    const best = bestCandidate?.startDate ?? null;
    const shown = chosen ? view.result.ranked.find((c) => c.startDate === chosen) ?? null : bestCandidate;
    const coming = shown ? shown.verdicts.filter((v) => v.status !== "busy").length : 0;
    const note = shown
      ? {
          title: capitalize(formatDayLong(shown.startDate).replace(/ (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)$/, "")),
          sub: chosen ? "C'est décidé" : coming === shown.verdicts.length ? "Tout le monde peut venir" : `${coming} sur ${shown.verdicts.length} peuvent venir`,
        }
      : null;
    return renderCard({
      title: s.title,
      line: chosen
        ? "C'est décidé ! Ajoutez la date à votre agenda."
        : `${event.organizerName} cherche le jour où tout le monde peut venir, ${formatWindow(s.windowStart, s.windowEnd)}.`,
      action: chosen ? "Voir la date" : "Cocher mes jours libres",
      picture: calendarPicture({ start: s.windowStart, end: s.windowEnd, circled: chosen ?? best, note }),
    });
  } catch {
    return renderCard({
      title: "On se voit quand ?",
      line: "Chacun coche ses jours libres, Tribu trouve le jour où tout le monde est là.",
      action: "Ouvrir Tribu",
      picture: calendarPicture({ start: "2026-12-14", end: "2027-01-03", circled: "2026-12-26", note: { title: "Samedi 26", sub: "Tout le monde peut venir" } }),
    });
  }
}
