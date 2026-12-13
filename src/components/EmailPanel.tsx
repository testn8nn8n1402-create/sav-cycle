"use client";

import { useState } from "react";
import type { Profile } from "@/lib/types";
import { capitalize } from "@/lib/format";

export function EmailPanel({ profile, seed }: { profile: Profile; seed: number }) {
  const [html, setHtml] = useState<string>("");
  const [subject, setSubject] = useState<string>("");
  const [status, setStatus] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const run = async (send: boolean) => {
    setLoading(true);
    setStatus("");
    try {
      const res = await fetch("/api/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile, seed, send }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error ?? "Erreur.");
      } else {
        setHtml(data.html);
        setSubject(data.subject);
        setStatus(data.result?.message ?? "");
      }
    } catch (e) {
      setStatus("Impossible de contacter le serveur.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="card">
        <h3 className="text-lg font-bold text-ink-900">📧 Email hebdomadaire</h3>
        <p className="mt-1 text-sm text-ink-500">
          Chaque {capitalize(profile.shoppingDay)}, tu reçois ta liste de courses + ton menu par email. Prévisualise-le
          ici.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => run(false)} disabled={loading}>
            {loading ? "…" : "Prévisualiser l'email"}
          </button>
          <button className="btn-ghost" onClick={() => run(true)} disabled={loading || !profile.email}>
            Envoyer à {profile.email || "(aucun email)"}
          </button>
        </div>
        {status && (
          <div className="mt-3 rounded-lg bg-ink-50 px-3 py-2 text-sm text-ink-600">{status}</div>
        )}
      </div>

      {html && (
        <div className="card p-0">
          <div className="border-b border-ink-100 px-4 py-2 text-xs text-ink-500">
            Sujet : <span className="font-semibold text-ink-700">{subject}</span>
          </div>
          <iframe title="Aperçu de l'email" srcDoc={html} className="h-[640px] w-full rounded-b-2xl" />
        </div>
      )}
    </div>
  );
}
