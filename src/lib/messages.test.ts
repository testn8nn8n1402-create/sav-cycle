import { describe, expect, it } from "vitest";
import { challengeMessage, decidedMessage, familyInviteMessage, inviteMessage, multiDayInviteMessage, whatsappUrl } from "./messages";

const e = { title: "Noël chez Mamie", organizerName: "Sam", windowStart: "2026-12-19", windowEnd: "2026-12-30" };
const link = "https://tribu.example/e/abc/repondre";

describe("messages WhatsApp", () => {
  it("finissent tous par le lien, seul sur sa ligne (pour que WhatsApp affiche l'aperçu)", () => {
    for (const text of [
      inviteMessage(e, link),
      decidedMessage(e, ["2026-12-26"], link),
      familyInviteMessage("La famille Martin", link),
      challengeMessage({ title: "La chorale du salon", how: "Chanter ensemble." }, null, link),
      multiDayInviteMessage("Yes Week de Sam", "Cette semaine je dis oui à tout 👉 {link}", link),
    ]) {
      const lines = text.split("\n");
      expect(lines[lines.length - 1]).toBe(link);
      expect(lines[0]).toMatch(/\*.+\*/);
    }
  });

  it("donne la période en français", () => {
    expect(inviteMessage(e, link)).toContain("entre le 19 et le 30 décembre");
  });

  it("retire le lien de la phrase d'invitation d'un défi", () => {
    const text = multiDayInviteMessage("Yes Week", "Envoie ta demande 👉 {link}", link);
    expect(text).not.toContain("{link}");
    expect(text).not.toContain("👉");
    expect(text.match(new RegExp(link.replace(/[.?*+^$[\]\\(){}|-]/g, "\\$&"), "g"))?.length).toBe(1);
  });

  it("encode le texte pour wa.me", () => {
    expect(whatsappUrl("a b&c")).toBe("https://wa.me/?text=a%20b%26c");
  });
});
