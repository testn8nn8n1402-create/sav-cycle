import { NextResponse } from "next/server";
import type { Profile } from "@/lib/types";
import { buildWeek } from "@/lib/engine/week";
import { renderWeeklyEmail } from "@/lib/email/template";
import { sendEmail } from "@/lib/email/send";

export const runtime = "nodejs";

// POST /api/weekly  — tâche hebdomadaire (cron).
//
// Protégée par CRON_SECRET : l'appelant doit envoyer
//   Authorization: Bearer <CRON_SECRET>
//
// Body: { profiles: Profile[] }  — en production, cette liste viendrait d'une
// base de données d'abonnés. Ici, le planificateur (Vercel Cron, GitHub Action,
// crontab…) la fournit ou la charge depuis ta source de données.
//
// Chaque profil reçoit sa liste de courses par email, le jour programmé.
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }
  }

  let body: { profiles?: Profile[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const profiles = body.profiles ?? [];
  if (profiles.length === 0) {
    return NextResponse.json({ error: "Aucun profil fourni" }, { status: 400 });
  }

  // Semaine ISO pour varier le plan d'une semaine à l'autre (seed).
  const seed = isoWeekSeed();

  const results = [];
  for (const profile of profiles) {
    if (!profile.email) {
      results.push({ email: null, status: "ignoré (pas d'email)" });
      continue;
    }
    const bundle = buildWeek(profile, seed);
    const email = renderWeeklyEmail(profile, bundle);
    const r = await sendEmail(profile.email, email);
    results.push({ email: profile.email, status: r.message, sent: r.sent, preview: r.preview });
  }

  return NextResponse.json({ ran: true, seed, count: results.length, results });
}

function isoWeekSeed(): number {
  const d = new Date();
  const onejan = new Date(d.getFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - onejan.getTime()) / 86400000 + onejan.getDay() + 1) / 7);
  return d.getFullYear() * 100 + week;
}
