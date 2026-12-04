import { addDays } from "../dates";
import { slotBounds } from "../scheduler/engine";
import type { EventSettings } from "../scheduler/types";

function icsStamp(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function escapeIcsText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Début et fin réels de l'événement choisi (premier jour → fin du créneau du dernier jour). */
export function eventBounds(settings: EventSettings, startDate: string): { start: number; end: number } {
  const lastDay = addDays(startDate, Math.max(1, settings.durationDays) - 1);
  return { start: slotBounds(startDate, settings).start, end: slotBounds(lastDay, settings).end };
}

/** Lien "Ajouter à Google Agenda" (aucune connexion nécessaire). */
export function googleCalendarLink(settings: EventSettings, startDate: string, details: string): string {
  const { start, end } = eventBounds(settings, startDate);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: settings.title,
    dates: `${icsStamp(start)}/${icsStamp(end)}`,
    details,
    ctz: settings.timezone,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

/** Fichier .ics de l'événement choisi (Apple Calendrier, Outlook, Google…). */
export function buildEventIcs(settings: EventSettings, startDate: string, uid: string, details: string): string {
  const { start, end } = eventBounds(settings, startDate);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tribu//On se voit quand//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}@tribu`,
    `DTSTAMP:${icsStamp(Date.now())}`,
    `DTSTART:${icsStamp(start)}`,
    `DTEND:${icsStamp(end)}`,
    `SUMMARY:${escapeIcsText(settings.title)}`,
    `DESCRIPTION:${escapeIcsText(details)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n") + "\r\n";
}
