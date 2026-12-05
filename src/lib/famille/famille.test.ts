import { describe, expect, it } from "vitest";
import { ALL_PACK_IDS, PACKS, getFamilyChallenge } from "./challenges";
import { dailyPicks, leaderboard, streak } from "./logic";
import type { Completion } from "./types";

const done = (challengeId: string, day: string, by = ["Léa"]): Completion => ({ challengeId, by, day, at: `${day}T10:00:00Z` });

describe("catalogue", () => {
  it("a des paquets de 10 défis complets et des identifiants uniques", () => {
    const ids = new Set<string>();
    for (const p of PACKS) {
      expect(p.challenges).toHaveLength(10);
      for (const c of p.challenges) {
        expect(c.title.length).toBeGreaterThan(3);
        expect(c.how.length).toBeGreaterThan(10);
        expect(ids.has(c.id)).toBe(false);
        ids.add(c.id);
        expect(getFamilyChallenge(c.id)).toBe(c);
      }
    }
    expect(ALL_PACK_IDS.length).toBe(PACKS.length);
  });
});

describe("défi du jour", () => {
  const candidates = PACKS[0].challenges.map((c) => c.id);

  it("est le même pour toute la famille un jour donné, et change d'un jour à l'autre", () => {
    const a = dailyPicks("abc", "2026-12-05", candidates, {});
    expect(dailyPicks("abc", "2026-12-05", candidates, {})).toEqual(a);
    const days = ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09"].map((d) => dailyPicks("abc", d, candidates, {})[0]);
    expect(new Set([a[0], ...days]).size).toBeGreaterThan(1);
  });

  it("garde le défi fait aujourd'hui et écarte ceux faits avant", () => {
    const first = dailyPicks("abc", "2026-12-05", candidates, {})[0];
    const today = dailyPicks("abc", "2026-12-05", candidates, { [first]: done(first, "2026-12-05") });
    expect(today[0]).toBe(first);
    const tomorrow = dailyPicks("abc", "2026-12-06", candidates, { [first]: done(first, "2026-12-05") });
    expect(tomorrow).not.toContain(first);
  });

  it("ne propose plus rien quand tout est fait", () => {
    const all = Object.fromEntries(candidates.map((id) => [id, done(id, "2026-12-01")]));
    expect(dailyPicks("abc", "2026-12-05", candidates, all)).toEqual([]);
  });
});

describe("série et classement", () => {
  it("compte les jours d'affilée, même si aujourd'hui n'est pas encore fait", () => {
    expect(streak(["2026-12-03", "2026-12-04", "2026-12-05"], "2026-12-05")).toBe(3);
    expect(streak(["2026-12-03", "2026-12-04"], "2026-12-05")).toBe(2);
    expect(streak(["2026-12-02", "2026-12-04"], "2026-12-05")).toBe(1);
    expect(streak(["2026-12-01"], "2026-12-05")).toBe(0);
  });

  it("classe les membres par nombre de défis, sans tenir compte des majuscules", () => {
    const board = leaderboard([done("a", "2026-12-01", ["Léa", "Mamie"]), done("b", "2026-12-02", ["léa"]), done("c", "2026-12-03", ["Hugo"])]);
    expect(board[0]).toEqual({ name: "Léa", count: 2 });
    expect(board.map((b) => b.name)).toEqual(["Léa", "Hugo", "Mamie"]);
  });
});
