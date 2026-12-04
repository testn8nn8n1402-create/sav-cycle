import ICAL from "ical.js";
import { isValidTimeZone, zonedTimeToUtcMs } from "../dates";
import type { BusyInterval } from "../scheduler/types";

type IcalTime = InstanceType<typeof ICAL.Time>;
type IcalComponent = InstanceType<typeof ICAL.Component>;
type IcalEvent = InstanceType<typeof ICAL.Event>;

const MAX_OCCURRENCES_SCANNED = 50_000;

export class IcsError extends Error {}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Convertit une heure iCalendar en ms UTC.
 * - heure UTC ou fuseau déclaré dans le fichier : conversion exacte ;
 * - date seule (événement "journée entière") ou heure flottante : interprétée dans `tzid`
 *   (TZID de l'événement si reconnu) sinon dans le fuseau de l'événement familial.
 */
function timeToMs(t: IcalTime, tzid: string | null, fallbackTz: string): number {
  const floating = !t.zone || t.zone === ICAL.Timezone.localTimezone;
  if (!t.isDate && !floating) return t.toUnixTime() * 1000;
  const tz = tzid && isValidTimeZone(tzid) ? tzid : fallbackTz;
  const day = `${t.year}-${pad(t.month)}-${pad(t.day)}`;
  if (t.isDate) return zonedTimeToUtcMs(day, "00:00", tz);
  return zonedTimeToUtcMs(day, `${pad(t.hour)}:${pad(t.minute)}`, tz) + t.second * 1000;
}

function tzidOf(component: IcalComponent): string | null {
  const prop = component.getFirstProperty("dtstart");
  const param = prop?.getParameter("tzid");
  return typeof param === "string" ? param : null;
}

function isIgnored(component: IcalComponent): boolean {
  const status = String(component.getFirstPropertyValue("status") ?? "").toUpperCase();
  const transp = String(component.getFirstPropertyValue("transp") ?? "").toUpperCase();
  return status === "CANCELLED" || transp === "TRANSPARENT";
}

/**
 * Extrait les créneaux occupés d'un fichier .ics entre `rangeStart` et `rangeEnd` (ms UTC).
 * Gère les événements récurrents (RRULE, EXDATE, occurrences modifiées).
 * Les titres, lieux et descriptions ne sont jamais conservés.
 */
export function parseIcsBusy(
  icsText: string,
  rangeStart: number,
  rangeEnd: number,
  fallbackTz: string,
): BusyInterval[] {
  let root: IcalComponent;
  try {
    root = new ICAL.Component(ICAL.parse(icsText));
  } catch {
    throw new IcsError("Le fichier d'agenda est illisible (format .ics attendu).");
  }
  if (root.name !== "vcalendar") {
    throw new IcsError("Ce n'est pas un agenda au format iCalendar (.ics).");
  }

  for (const vtz of root.getAllSubcomponents("vtimezone")) {
    try {
      ICAL.TimezoneService.register(vtz);
    } catch {
      /* fuseau mal formé : on retombera sur le fuseau par défaut */
    }
  }

  const vevents = root.getAllSubcomponents("vevent");
  const masters = new Map<string, IcalEvent>();
  const exceptions: IcalComponent[] = [];
  const singles: IcalComponent[] = [];

  for (const vevent of vevents) {
    const uid = String(vevent.getFirstPropertyValue("uid") ?? "");
    if (vevent.hasProperty("recurrence-id")) exceptions.push(vevent);
    else if (vevent.hasProperty("rrule") || vevent.hasProperty("rdate")) {
      masters.set(uid || `__no_uid_${masters.size}`, new ICAL.Event(vevent));
    } else singles.push(vevent);
  }

  for (const ex of exceptions) {
    const uid = String(ex.getFirstPropertyValue("uid") ?? "");
    const master = masters.get(uid);
    if (master) master.relateException(ex);
    else singles.push(ex); // occurrence orpheline : on la traite comme un événement simple
  }

  const busy: BusyInterval[] = [];
  const push = (start: number, end: number) => {
    if (end <= start) return;
    if (end <= rangeStart || start >= rangeEnd) return;
    busy.push({ start, end });
  };

  for (const vevent of singles) {
    if (isIgnored(vevent)) continue;
    const event = new ICAL.Event(vevent);
    if (!event.startDate) continue;
    const tzid = tzidOf(vevent);
    const start = timeToMs(event.startDate, tzid, fallbackTz);
    const end = event.endDate ? timeToMs(event.endDate, tzid, fallbackTz) : start;
    push(start, end);
  }

  let scanned = 0;
  for (const master of masters.values()) {
    if (isIgnored(master.component)) continue;
    const tzid = tzidOf(master.component);
    const iterator = master.iterator();
    for (let next = iterator.next(); next; next = iterator.next()) {
      if (++scanned > MAX_OCCURRENCES_SCANNED) break;
      const details = master.getOccurrenceDetails(next);
      const start = timeToMs(details.startDate, tzidOf(details.item.component) ?? tzid, fallbackTz);
      // Les occurrences sont triées par date d'origine ; une marge d'une semaine couvre les occurrences déplacées.
      if (timeToMs(next, tzid, fallbackTz) > rangeEnd + 7 * 86_400_000) break;
      if (isIgnored(details.item.component)) continue;
      const end = timeToMs(details.endDate, tzidOf(details.item.component) ?? tzid, fallbackTz);
      push(start, end);
    }
  }

  return busy.sort((a, b) => a.start - b.start);
}
