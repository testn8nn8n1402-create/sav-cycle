"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { adminTokenKey, api, meKey, writeLocal } from "@/lib/client";
import { PACKS } from "@/lib/famille/challenges";

/** Création du carnet de défis de la famille. */
export function FamilyStart() {
  const router = useRouter();
  const [familyName, setFamilyName] = useState("");
  const [creatorName, setCreatorName] = useState("");
  const [packs, setPacks] = useState<string[]>(PACKS.map((p) => p.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!creatorName.trim()) {
      setError("Écrivez votre prénom.");
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ id: string; adminToken: string }>("/api/familles", {
        body: {
          familyName,
          creatorName,
          packIds: packs,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Paris",
        },
      });
      writeLocal(adminTokenKey("famille", res.id), res.adminToken);
      writeLocal(meKey("famille", res.id), creatorName.trim());
      router.push(`/f/${res.id}?nouveau=1`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card highlight stack">
      <div className="section-head" style={{ justifyContent: "flex-start" }}>
        <span className="card-icon" aria-hidden>
          ✏️
        </span>
        <h2>Créer le carnet de ma famille</h2>
      </div>
      <div className="grid2">
        <label className="field">
          Votre prénom
          <input type="text" value={creatorName} onChange={(e) => setCreatorName(e.target.value)} maxLength={40} placeholder="Ex. Sam" />
        </label>
        <label className="field">
          Le nom de la famille (facultatif)
          <input type="text" value={familyName} onChange={(e) => setFamilyName(e.target.value)} maxLength={60} placeholder="Ex. La famille Martin" />
        </label>
      </div>
      <details className="more">
        <summary>Choisir les thèmes ({packs.length} sur {PACKS.length})</summary>
        <div className="chip-row" style={{ marginTop: 8 }}>
          {PACKS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`chip big-chip ${packs.includes(p.id) ? "on" : ""}`}
              aria-pressed={packs.includes(p.id)}
              onClick={() => setPacks((l) => (l.includes(p.id) ? l.filter((x) => x !== p.id) : [...l, p.id]))}
            >
              {p.emoji} {p.name}
            </button>
          ))}
        </div>
      </details>
      {error && <p className="error">{error}</p>}
      <button type="submit" className="big" disabled={busy || packs.length === 0}>
        {busy ? "Création…" : "Créer le carnet"}
      </button>
    </form>
  );
}
