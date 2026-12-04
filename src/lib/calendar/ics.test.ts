import { describe, expect, it } from "vitest";
import { zonedTimeToUtcMs } from "../dates";
import { IcsError, parseIcsBusy } from "./ics";
import { normalizeCalendarUrl } from "./fetch-ics";
import { parseFreeBusy } from "./google";

const TZ = "Europe/Paris";
const RANGE_START = Date.parse("2026-12-01T00:00:00Z");
const RANGE_END = Date.parse("2027-01-10T00:00:00Z");

const VTIMEZONE_PARIS = `BEGIN:VTIMEZONE
TZID:Europe/Paris
BEGIN:DAYLIGHT
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
TZNAME:CEST
DTSTART:19700329T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
TZNAME:CET
DTSTART:19701025T030000
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
END:STANDARD
END:VTIMEZONE`;

function cal(body: string): string {
  return `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:test\r\n${VTIMEZONE_PARIS}\r\n${body}\r\nEND:VCALENDAR\r\n`.replace(
    /\r?\n/g,
    "\r\n",
  );
}

const iso = (ms: number) => new Date(ms).toISOString();

describe("parseIcsBusy", () => {
  it("lit un rendez-vous avec fuseau, en UTC et sur une journée entière", () => {
    const busy = parseIcsBusy(
      cal(`BEGIN:VEVENT
UID:1
DTSTART;TZID=Europe/Paris:20261224T190000
DTEND;TZID=Europe/Paris:20261224T230000
SUMMARY:Réveillon belle-famille
END:VEVENT
BEGIN:VEVENT
UID:2
DTSTART:20261226T120000Z
DTEND:20261226T140000Z
END:VEVENT
BEGIN:VEVENT
UID:3
DTSTART;VALUE=DATE:20261228
DTEND;VALUE=DATE:20261230
SUMMARY:Ski
END:VEVENT`),
      RANGE_START,
      RANGE_END,
      TZ,
    );
    expect(busy.map((b) => [iso(b.start), iso(b.end)])).toEqual([
      ["2026-12-24T18:00:00.000Z", "2026-12-24T22:00:00.000Z"],
      ["2026-12-26T12:00:00.000Z", "2026-12-26T14:00:00.000Z"],
      ["2026-12-27T23:00:00.000Z", "2026-12-29T23:00:00.000Z"],
    ]);
    // Aucun titre n'est conservé
    expect(JSON.stringify(busy)).not.toContain("Ski");
  });

  it("déplie les événements récurrents avec exceptions et annulations", () => {
    const busy = parseIcsBusy(
      cal(`BEGIN:VEVENT
UID:foot
DTSTART;TZID=Europe/Paris:20260902T180000
DTEND;TZID=Europe/Paris:20260902T193000
RRULE:FREQ=WEEKLY;BYDAY=WE
EXDATE;TZID=Europe/Paris:20261223T180000
SUMMARY:Foot
END:VEVENT
BEGIN:VEVENT
UID:foot
RECURRENCE-ID;TZID=Europe/Paris:20261216T180000
DTSTART;TZID=Europe/Paris:20261217T100000
DTEND;TZID=Europe/Paris:20261217T120000
SUMMARY:Foot (décalé)
END:VEVENT
BEGIN:VEVENT
UID:foot
RECURRENCE-ID;TZID=Europe/Paris:20261209T180000
DTSTART;TZID=Europe/Paris:20261209T180000
DTEND;TZID=Europe/Paris:20261209T193000
STATUS:CANCELLED
END:VEVENT`),
      Date.parse("2026-12-07T00:00:00Z"),
      Date.parse("2027-01-01T00:00:00Z"),
      TZ,
    );
    expect(busy.map((b) => iso(b.start))).toEqual([
      // 9 déc annulé, 16 déc déplacé au 17 à 10h, 23 déc exclu, 30 déc normal
      "2026-12-17T09:00:00.000Z",
      "2026-12-30T17:00:00.000Z",
    ]);
  });

  it("ignore les événements marqués 'disponible' (TRANSP:TRANSPARENT)", () => {
    const busy = parseIcsBusy(
      cal(`BEGIN:VEVENT
UID:x
DTSTART;VALUE=DATE:20261225
DTEND;VALUE=DATE:20261226
TRANSP:TRANSPARENT
SUMMARY:Noël (jour férié)
END:VEVENT`),
      RANGE_START,
      RANGE_END,
      TZ,
    );
    expect(busy).toEqual([]);
  });

  it("interprète un TZID sans VTIMEZONE comme un fuseau IANA", () => {
    const text = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:y\r\nDTSTART;TZID=America/New_York:20261224T100000\r\nDTEND;TZID=America/New_York:20261224T110000\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
    const busy = parseIcsBusy(text, RANGE_START, RANGE_END, TZ);
    expect(iso(busy[0].start)).toBe("2026-12-24T15:00:00.000Z");
  });

  it("refuse un contenu qui n'est pas un agenda", () => {
    expect(() => parseIcsBusy("<html>coucou</html>", RANGE_START, RANGE_END, TZ)).toThrow(IcsError);
  });

  it("le fuseau Paris est bien pris en compte", () => {
    expect(iso(zonedTimeToUtcMs("2026-07-14", "12:00", TZ))).toBe("2026-07-14T10:00:00.000Z");
  });
});

describe("normalizeCalendarUrl", () => {
  it("transforme webcal:// en https://", () => {
    expect(normalizeCalendarUrl(" webcal://p01-caldav.icloud.com/published/2/abc ").href).toBe(
      "https://p01-caldav.icloud.com/published/2/abc",
    );
  });

  it("explique l'erreur quand on colle le lien d'affichage Google", () => {
    expect(() => normalizeCalendarUrl("https://calendar.google.com/calendar/embed?src=abc")).toThrow(/iCal/);
  });

  it("refuse les protocoles exotiques", () => {
    expect(() => normalizeCalendarUrl("file:///etc/passwd")).toThrow(IcsError);
  });
});

describe("parseFreeBusy (Google)", () => {
  it("convertit la réponse freeBusy", () => {
    expect(
      parseFreeBusy({
        calendars: { primary: { busy: [{ start: "2026-12-24T18:00:00Z", end: "2026-12-24T22:00:00Z" }] } },
      }),
    ).toEqual([{ start: Date.parse("2026-12-24T18:00:00Z"), end: Date.parse("2026-12-24T22:00:00Z") }]);
  });

  it("remonte les erreurs Google", () => {
    expect(() => parseFreeBusy({ calendars: { primary: { errors: [{ reason: "notFound" }] } } })).toThrow(
      /notFound/,
    );
  });
});
