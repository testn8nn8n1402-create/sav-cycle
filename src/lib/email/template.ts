import type { Profile } from "@/lib/types";
import type { WeekBundle } from "@/lib/engine/week";
import { getRecipe } from "@/lib/data/recipes";
import { chf, qtyLabel, capitalize } from "@/lib/format";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

// Construit l'email hebdomadaire : plan résumé + liste de courses groupée +
// recommandation magasin/livraison + meilleur moment.
export function renderWeeklyEmail(profile: Profile, bundle: WeekBundle): RenderedEmail {
  const { plan, list, optimization } = bundle;

  const subject = `🛒 Ta liste de courses de la semaine — ${chf(optimization.cheapestTotalChf)}`;

  // Liste groupée par catégorie.
  const byCat = new Map<string, typeof list.items>();
  for (const item of list.items) {
    const arr = byCat.get(item.category) ?? [];
    arr.push(item);
    byCat.set(item.category, arr);
  }

  const listHtml = [...byCat.entries()]
    .map(
      ([cat, items]) => `
      <tr><td style="padding:14px 0 4px;font-weight:700;color:#107343;font-size:13px;text-transform:uppercase;letter-spacing:.04em">${cat}</td></tr>
      ${items
        .map(
          (it) =>
            `<tr><td style="padding:3px 0;color:#303644;font-size:15px">☐ ${it.name} — <strong>${it.packs}×</strong> <span style="color:#62718b">(${qtyLabel(
              it.neededQty,
              it.unit,
            )} au total)</span></td></tr>`,
        )
        .join("")}`,
    )
    .join("");

  const tip = optimization.bestTimeTips[0];
  const reco = optimization.recommendation;
  const recoLine =
    reco === "livraison" && optimization.delivery
      ? `Livraison conseillée : <strong>${optimization.delivery.provider}</strong> — ${chf(
          optimization.delivery.totalChf,
        )} (frais ${chf(optimization.delivery.deliveryFeeChf)}), réception <strong>${
          optimization.delivery.nextDeliveryDay
        }</strong>.`
      : `En magasin : <strong>${optimization.store.primary.chainName}</strong> — ${chf(
          optimization.store.primary.subtotalChf,
        )} en un passage, ou ${chf(optimization.store.split?.totalChf ?? 0)} en répartissant sur ${
          optimization.store.split?.storesToVisit ?? 1
        } enseignes.`;

  const html = `<!doctype html><html lang="fr"><body style="margin:0;background:#f6f7f9;font-family:ui-sans-serif,system-ui,Segoe UI,Roboto,Arial,sans-serif">
  <div style="max-width:600px;margin:0 auto;padding:24px">
    <div style="background:#0f9150;border-radius:16px;padding:24px;color:#fff">
      <div style="font-size:13px;opacity:.9;letter-spacing:.08em;text-transform:uppercase">SAV Cycle · Suisse</div>
      <div style="font-size:24px;font-weight:800;margin-top:6px">Tes courses de la semaine</div>
      <div style="font-size:15px;margin-top:8px;opacity:.95">Budget visé ${chf(
        profile.weeklyBudgetChf,
      )} · ${profile.householdSize} pers. · estimé <strong>${chf(optimization.cheapestTotalChf)}</strong></div>
    </div>

    <div style="background:#fff;border-radius:16px;padding:20px;margin-top:16px;border:1px solid #eceef2">
      <div style="font-weight:700;color:#303644;font-size:17px;margin-bottom:6px">💡 ${recoLine}</div>
      <div style="color:#62718b;font-size:14px">${optimization.reasoning}</div>
    </div>

    <div style="background:#eefdf3;border-radius:16px;padding:20px;margin-top:16px;border:1px solid #d6f9e1">
      <div style="font-weight:700;color:#107343;font-size:15px">🕑 Meilleur moment : ${tip.when}</div>
      <div style="color:#303644;font-size:14px;margin-top:4px">${tip.detail}</div>
    </div>

    <div style="background:#fff;border-radius:16px;padding:20px;margin-top:16px;border:1px solid #eceef2">
      <div style="font-weight:800;color:#303644;font-size:18px;margin-bottom:4px">Liste de courses</div>
      <table style="width:100%;border-collapse:collapse">${listHtml}</table>
    </div>

    <div style="background:#fff;border-radius:16px;padding:20px;margin-top:16px;border:1px solid #eceef2">
      <div style="font-weight:800;color:#303644;font-size:18px;margin-bottom:8px">Menu de la semaine</div>
      ${plan.meals
        .map((m) => {
          const r = getRecipe(m.recipeId);
          return `<div style="padding:4px 0;color:#303644;font-size:14px"><strong style="color:#62718b;text-transform:capitalize">${capitalize(
            m.day,
          )} ${m.slot}</strong> — ${r.title}</div>`;
        })
        .join("")}
    </div>

    <div style="text-align:center;color:#8290a7;font-size:12px;margin-top:20px;line-height:1.6">
      Prix indicatifs (données représentatives, pas de prix officiels en temps réel).<br/>
      Tu reçois cet email car tu as programmé tes courses le ${profile.shoppingDay} sur SAV Cycle.
    </div>
  </div></body></html>`;

  const text = buildText(profile, bundle);
  return { subject, html, text };
}

function buildText(profile: Profile, bundle: WeekBundle): string {
  const { plan, list, optimization } = bundle;
  const lines: string[] = [];
  lines.push("SAV CYCLE — TES COURSES DE LA SEMAINE");
  lines.push(`Budget ${chf(profile.weeklyBudgetChf)} · ${profile.householdSize} pers. · estimé ${chf(optimization.cheapestTotalChf)}`);
  lines.push("");
  lines.push(`Recommandation : ${optimization.reasoning}`);
  lines.push("");
  lines.push("LISTE DE COURSES");
  let cat = "";
  for (const it of list.items) {
    if (it.category !== cat) {
      cat = it.category;
      lines.push(`\n[${cat}]`);
    }
    lines.push(`- ${it.name} : ${it.packs}x (${qtyLabel(it.neededQty, it.unit)})`);
  }
  lines.push("");
  lines.push("MENU");
  for (const m of plan.meals) {
    lines.push(`${capitalize(m.day)} ${m.slot} — ${getRecipe(m.recipeId).title}`);
  }
  return lines.join("\n");
}
