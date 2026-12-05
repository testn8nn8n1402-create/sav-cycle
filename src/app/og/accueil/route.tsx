import { calendarPicture, renderCard } from "@/lib/og";

export async function GET() {
  return renderCard({
    title: "Le bon jour pour se voir en famille",
    line: "Chacun coche ses jours libres, Tribu trouve le jour où tout le monde est là.",
    action: "Essayer Tribu",
    picture: calendarPicture({
      start: "2026-12-14",
      end: "2027-01-03",
      circled: "2026-12-26",
      green: ["2026-12-19", "2026-12-20", "2026-12-24", "2026-12-26", "2026-12-27"],
      note: { title: "Samedi 26", sub: "Tout le monde peut venir" },
    }),
  });
}
