import type { RenderedEmail } from "@/lib/email/template";

export interface SendResult {
  sent: boolean;
  preview: boolean;
  provider: string;
  message: string;
}

// Envoi d'email via Resend (https://resend.com) si RESEND_API_KEY est défini.
// Sinon, mode aperçu : rien n'est envoyé, l'email est juste renvoyé pour
// affichage. Aucune dépendance externe — on utilise fetch().
export async function sendEmail(to: string, email: RenderedEmail): Promise<SendResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "SAV Cycle <onboarding@resend.dev>";

  if (!apiKey) {
    return {
      sent: false,
      preview: true,
      provider: "aucun",
      message:
        "Mode aperçu : aucune clé RESEND_API_KEY configurée, l'email n'a pas été envoyé. Ajoute la clé dans .env pour activer l'envoi réel.",
    };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: email.subject,
      html: email.html,
      text: email.text,
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    return {
      sent: false,
      preview: false,
      provider: "resend",
      message: `Échec de l'envoi (${res.status}) : ${detail.slice(0, 200)}`,
    };
  }

  return { sent: true, preview: false, provider: "resend", message: `Email envoyé à ${to}.` };
}
