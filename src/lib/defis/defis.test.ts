import { describe, expect, it } from "vitest";
import { challengeDays, planAgenda } from "./agenda";
import { FORMATS, getFormat } from "./formats";
import { buildDayKit, buildFinaleKit, buildTeaserKit, fill } from "./kit";
import type { ChallengeEntry } from "./types";

let seq = 0;
function entry(from: string, opts: Partial<ChallengeEntry> = {}): ChallengeEntry {
  seq += 1;
  return {
    id: `e${seq}`,
    from,
    text: `demande de ${from}`,
    practical: "",
    preferredDay: null,
    assignedDay: null,
    done: false,
    createdAt: `2026-12-01T00:00:${String(seq).padStart(2, "0")}Z`,
    ...opts,
  };
}

describe("planAgenda", () => {
  const days = challengeDays("2026-12-07", 3);

  it("respecte le jour souhaité puis remplit les jours les moins chargés", () => {
    const { byDay, reserve } = planAgenda(
      days,
      [entry("A", { preferredDay: "2026-12-08" }), entry("B", { preferredDay: "2026-12-08" }), entry("C"), entry("D")],
      1,
    );
    expect(byDay["2026-12-08"].map((e) => e.from)).toEqual(["A"]);
    expect(byDay["2026-12-07"].map((e) => e.from)).toEqual(["B"]);
    expect(byDay["2026-12-09"].map((e) => e.from)).toEqual(["C"]);
    expect(reserve.map((e) => e.from)).toEqual(["D"]);
  });

  it("le placement manuel du créateur est prioritaire", () => {
    const { byDay, reserve } = planAgenda(
      days,
      [entry("A", { preferredDay: "2026-12-07" }), entry("B", { assignedDay: "2026-12-07" }), entry("C", { assignedDay: "reserve" })],
      2,
    );
    expect(byDay["2026-12-07"].map((e) => e.from)).toEqual(["B", "A"]);
    expect(reserve.map((e) => e.from)).toEqual(["C"]);
  });
});

describe("kits TikTok", () => {
  it("tous les gabarits sont remplis (aucune accolade restante)", () => {
    for (const f of FORMATS) {
      const v = { creator: "Sam", n: 3, total: f.defaultDays, from: "Léa", request: "karaoké", mission: "cuisiner", link: "https://x" };
      const kits = [buildDayKit(f, v), buildTeaserKit(f, v), buildFinaleKit(f, v, ["Léa : karaoké"])];
      const all = JSON.stringify(kits) + fill(f.invite, v) + fill(f.rule, v) + fill(f.askTitle, v);
      expect(all, f.id).not.toMatch(/\{\w+\}/);
      expect(kits[0].hooks.length, f.id).toBeGreaterThan(0);
    }
  });

  it("n'affiche pas une accroche qui citerait une demande cachée", () => {
    const f = getFormat("avent-humain")!;
    const kit = buildDayKit(f, { creator: "Sam", n: 2, total: 24, from: "Léa", request: null });
    expect(kit.hooks.every((h) => !h.includes("«"))).toBe(true);
    expect(kit.label).toBe("CASE 2/24");
  });

  it("la Yes Week produit l'accroche attendue", () => {
    const kit = buildDayKit(getFormat("yes-week")!, { creator: "Sam", n: 3, total: 7, from: "Léa", request: "karaoké ce soir" });
    expect(kit.hooks[0]).toBe("Jour 3/7 de ma Yes Week : Léa m'a demandé « karaoké ce soir » 😳");
    expect(kit.overlay[0]).toBe("JOUR 3/7");
  });
});
