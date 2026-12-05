import { describe, expect, it } from "vitest";
import { zonedTimeToUtcMs } from "../dates";
import { findBestDates, mergeIntervals, slotBounds } from "./engine";
import type { EventSettings, ParticipantAvailability } from "./types";

const TZ = "Europe/Paris";

const noel: EventSettings = {
  title: "Noël en famille",
  timezone: TZ,
  windowStart: "2026-12-20",
  windowEnd: "2026-12-28",
  slot: { kind: "soir", start: "18:30", end: "23:30" },
  durationDays: 1,
  preferredWeekdays: [],
  idealDates: ["2026-12-24", "2026-12-25"],
  excludedDates: [],
};

function person(
  id: string,
  opts: Partial<ParticipantAvailability> = {},
): ParticipantAvailability {
  return { id, name: id, importance: "important", busy: [], marks: {}, responded: true, ...opts };
}

function busyDay(day: string, from = "00:00", to = "24:00") {
  return { start: zonedTimeToUtcMs(day, from, TZ), end: zonedTimeToUtcMs(day, to, TZ) };
}

describe("mergeIntervals", () => {
  it("fusionne les chevauchements et ignore les intervalles vides", () => {
    expect(
      mergeIntervals([
        { start: 5, end: 10 },
        { start: 0, end: 6 },
        { start: 12, end: 12 },
        { start: 11, end: 15 },
      ]),
    ).toEqual([
      { start: 0, end: 10 },
      { start: 11, end: 15 },
    ]);
  });
});

describe("slotBounds", () => {
  it("convertit le créneau du soir en UTC (Paris = UTC+1 en décembre)", () => {
    const b = slotBounds("2026-12-24", noel);
    expect(new Date(b.start).toISOString()).toBe("2026-12-24T17:30:00.000Z");
    expect(new Date(b.end).toISOString()).toBe("2026-12-24T22:30:00.000Z");
  });

  it("gère un créneau qui finit après minuit", () => {
    const b = slotBounds("2026-12-31", { ...noel, slot: { kind: "custom", start: "20:00", end: "02:00" } });
    expect(new Date(b.end).toISOString()).toBe("2027-01-01T01:00:00.000Z");
  });
});

describe("findBestDates", () => {
  it("privilégie une date idéale quand tout le monde est libre", () => {
    const r = findBestDates(noel, [person("Léa"), person("Paul")]);
    expect(r.best?.startDate).toBe("2026-12-24");
    expect(r.best?.counts).toEqual({ free: 2, partial: 0, busy: 0 });
    expect(r.planB).toBeNull();
    expect(r.headline).toContain("tout le monde est disponible");
  });

  it("évite une date où quelqu'un est pris dans son agenda", () => {
    const r = findBestDates(noel, [
      person("Léa", { busy: [busyDay("2026-12-24"), busyDay("2026-12-25")] }),
      person("Paul"),
    ]);
    expect(r.best?.dates).not.toContain("2026-12-24");
    expect(r.best?.dates).not.toContain("2026-12-25");
    expect(r.best?.counts.busy).toBe(0);
  });

  it("un petit rendez-vous rend la personne 'avec contrainte', pas absente", () => {
    const r = findBestDates({ ...noel, windowStart: "2026-12-24", windowEnd: "2026-12-24" }, [
      person("Léa", { busy: [busyDay("2026-12-24", "18:00", "19:00")] }),
    ]);
    expect(r.best?.verdicts[0].status).toBe("partial");
    expect(r.best?.verdicts[0].reason).toBe("agenda");
  });

  it("les marques manuelles priment sur l'agenda", () => {
    const r = findBestDates({ ...noel, windowStart: "2026-12-24", windowEnd: "2026-12-25" }, [
      person("Mamie", { marks: { "2026-12-24": "off", "2026-12-25": "ideal" }, busy: [busyDay("2026-12-25")] }),
    ]);
    const byDate = Object.fromEntries(r.ranked.map((c) => [c.startDate, c.verdicts[0].status]));
    expect(byDate["2026-12-24"]).toBe("busy");
    expect(byDate["2026-12-25"]).toBe("free");
  });

  it("un jour coché « oui » est libre même si l'agenda dit occupé", () => {
    const r = findBestDates({ ...noel, windowStart: "2026-12-24", windowEnd: "2026-12-25" }, [
      person("Léa", { marks: { "2026-12-24": "yes", "2026-12-25": "off" }, busy: [busyDay("2026-12-24")] }),
    ]);
    const byDate = Object.fromEntries(r.ranked.map((c) => [c.startDate, c.verdicts[0].status]));
    expect(byDate["2026-12-24"]).toBe("free");
    expect(byDate["2026-12-25"]).toBe("busy");
    expect(r.best?.startDate).toBe("2026-12-24");
  });

  it("une personne indispensable absente fait fortement chuter la date", () => {
    const r = findBestDates({ ...noel, windowStart: "2026-12-24", windowEnd: "2026-12-26", idealDates: [] }, [
      person("Mamie", { importance: "indispensable", marks: { "2026-12-24": "off" } }),
      person("A", { marks: { "2026-12-25": "off" } }),
      person("B", { marks: { "2026-12-25": "off" } }),
      person("C", { marks: { "2026-12-26": "off" } }),
    ]);
    // Le 24 n'a qu'une absente (Mamie) mais elle est indispensable : il doit passer derrière.
    expect(r.best?.startDate).toBe("2026-12-26");
    expect(r.ranked.at(-1)?.startDate).toBe("2026-12-24");
  });

  it("propose des plans B quand aucune date ne convient à tout le monde", () => {
    const r = findBestDates({ ...noel, windowStart: "2026-12-23", windowEnd: "2026-12-26", idealDates: [] }, [
      person("Léa", { marks: { "2026-12-23": "off", "2026-12-24": "off" } }),
      person("Paul", { marks: { "2026-12-25": "off", "2026-12-26": "off" } }),
      person("Zoé", { marks: { "2026-12-23": "off", "2026-12-26": "off" } }),
    ]);
    expect(r.perfectCount).toBe(0);
    expect(r.planB).not.toBeNull();
    // Chaque date n'exclut qu'une personne : on doit proposer "si X se libère".
    expect(r.planB!.unlocks.length).toBeGreaterThan(0);
    // En deux fois, on peut voir tout le monde.
    expect(r.planB!.split).not.toBeNull();
    expect(r.planB!.split!.missing).toEqual([]);
  });

  it("gère les événements sur plusieurs jours (week-end)", () => {
    const r = findBestDates(
      {
        ...noel,
        windowStart: "2026-12-18",
        windowEnd: "2026-12-27",
        durationDays: 2,
        preferredWeekdays: [0, 6],
        idealDates: [],
        slot: { kind: "journee", start: "10:00", end: "23:00" },
      },
      [person("Léa", { marks: { "2026-12-20": "off" } }), person("Paul")],
    );
    expect(r.best?.dates).toEqual(["2026-12-26", "2026-12-27"]);
    expect(r.best?.perks).toContain("Jour préféré");
    expect(r.alternatives.every((a) => !a.dates.some((d) => r.best!.dates.includes(d)))).toBe(true);
  });

  it("ignore les personnes qui n'ont pas encore répondu", () => {
    const r = findBestDates(noel, [person("Léa"), person("Tonton", { responded: false })]);
    expect(r.pending).toEqual([{ id: "Tonton", name: "Tonton" }]);
    expect(r.best?.verdicts.map((v) => v.name)).toEqual(["Léa"]);
  });

  it("à défaut de date idéale, préfère une date proche", () => {
    const r = findBestDates({ ...noel, windowStart: "2026-12-18", windowEnd: "2026-12-30" }, [
      person("Léa", { marks: { "2026-12-24": "off", "2026-12-25": "off" } }),
    ]);
    expect(["2026-12-23", "2026-12-26"]).toContain(r.best?.startDate);
    expect(r.best?.perks).toContain("Proche de la date idéale");
  });

  it("respecte les dates exclues par l'organisateur", () => {
    const r = findBestDates({ ...noel, excludedDates: ["2026-12-24"] }, [person("Léa")]);
    expect(r.ranked.some((c) => c.dates.includes("2026-12-24"))).toBe(false);
    expect(r.best?.startDate).toBe("2026-12-25");
  });
});
