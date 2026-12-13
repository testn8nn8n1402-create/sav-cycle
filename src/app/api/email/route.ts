import { NextResponse } from "next/server";
import type { Profile } from "@/lib/types";
import { buildWeek } from "@/lib/engine/week";
import { renderWeeklyEmail } from "@/lib/email/template";
import { sendEmail } from "@/lib/email/send";

export const runtime = "nodejs";

// POST /api/email
// Body: { profile: Profile, seed?: number, send?: boolean }
// - send=false (défaut) → renvoie l'aperçu (sujet + html + texte) sans envoyer.
// - send=true → tente l'envoi réel à profile.email (si RESEND_API_KEY présent).
export async function POST(req: Request) {
  let body: { profile?: Profile; seed?: number; send?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const profile = body.profile;
  if (!profile) {
    return NextResponse.json({ error: "Profil manquant" }, { status: 400 });
  }

  const bundle = buildWeek(profile, body.seed ?? 1);
  const email = renderWeeklyEmail(profile, bundle);

  if (body.send) {
    if (!profile.email) {
      return NextResponse.json({ error: "Adresse email manquante dans le profil" }, { status: 400 });
    }
    const result = await sendEmail(profile.email, email);
    return NextResponse.json({ subject: email.subject, html: email.html, text: email.text, result });
  }

  return NextResponse.json({
    subject: email.subject,
    html: email.html,
    text: email.text,
    result: { sent: false, preview: true, provider: "aucun", message: "Aperçu uniquement." },
  });
}
