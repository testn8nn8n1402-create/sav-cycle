import { WEEKDAY_LABELS, weekday } from "@/lib/dates";

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** Une petite page de calendrier : le mois, le numéro du jour, le jour de la semaine. */
export function DateTile({ day, big = false }: { day: string; big?: boolean }) {
  return (
    <span className={`date-tile ${big ? "big" : ""}`} aria-hidden>
      <span className="dt-month">{MONTHS[Number(day.slice(5, 7)) - 1]}</span>
      <span className="dt-day">{Number(day.slice(8, 10))}</span>
      <span className="dt-wd">{WEEKDAY_LABELS[weekday(day)]}</span>
    </span>
  );
}
