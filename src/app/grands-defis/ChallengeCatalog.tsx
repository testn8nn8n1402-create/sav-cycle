"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { adminTokenKey, api, writeLocal } from "@/lib/client";
import { addDays, todayIn } from "@/lib/dates";
import { FORMATS, type ChallengeFormat } from "@/lib/defis/formats";
import { fill } from "@/lib/defis/kit";

export function ChallengeCatalog() {
  const router = useRouter();
  const tomorrow = useMemo(() => addDays(todayIn("Europe/Paris"), 1), []);
  const [selected, setSelected] = useState<ChallengeFormat | null>(null);
  const [creatorName, setCreatorName] = useState("");
  const [startDate, setStartDate] = useState(tomorrow);
  const [days, setDays] = useState(7);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function pick(f: ChallengeFormat) {
    setSelected(f);
    setDays(f.defaultDays);
    setError(null);
    setTimeout(() => document.getElementById("lancer")?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ id: string; adminToken: string }>("/api/defis", {
        body: {
          formatId: selected.id,
          creatorName,
          startDate,
          days,
          title,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Paris",
        },
      });
      writeLocal(adminTokenKey("defi", res.id), res.adminToken);
      router.push(`/d/${res.id}?nouveau=1`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="grid2">
        {FORMATS.map((f) => (
          <button key={f.id} type="button" className={`format-card ${selected?.id === f.id ? "on" : ""}`} onClick={() => pick(f)}>
            <div className="banner" style={{ background: `linear-gradient(135deg, ${f.colors[0]}, ${f.colors[1]})` }}>
              <span className="emoji">{f.emoji}</span>
              <strong>{f.name}</strong>
            </div>
            <div className="body">
              <span>{f.tagline}</span>
              <span className="small muted">💡 {f.why}</span>
              <div className="row">
                {f.original ? <span className="badge">Concept original</span> : <span className="badge">Ton concept</span>}
                <span className="badge" style={{ background: "#f1f0f4", color: "var(--muted)" }}>
                  {f.mode === "tirage" ? "Tirage au sort" : f.secret ? "Surprises cachées" : "Demandes des proches"}
                </span>
              </div>
            </div>
          </button>
        ))}
      </div>

      {selected && (
        <form id="lancer" onSubmit={submit} className="card highlight stack">
          <h2>
            {selected.emoji} Lancer « {selected.name} »
          </h2>
          <p className="muted">{creatorName.trim() ? fill(selected.rule, { creator: creatorName.trim(), n: 1, total: days }) : selected.tagline}</p>
          <div className="grid2">
            <label className="field">
              Ton prénom / pseudo
              <input type="text" value={creatorName} onChange={(e) => setCreatorName(e.target.value)} required maxLength={40} placeholder="Sam" />
            </label>
            <label className="field">
              Titre (optionnel)
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder={`${selected.name} de ${creatorName || "Sam"}`} />
            </label>
            <label className="field">
              Début
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </label>
            <label className="field">
              Durée ({selected.minDays} à {selected.maxDays} jours)
              <input
                type="text"
                inputMode="numeric"
                value={days}
                onChange={(e) => setDays(Number(e.target.value.replace(/\D/g, "")) || 0)}
              />
            </label>
          </div>
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={busy}>
            {busy ? "Création…" : "Créer mon défi et l'agenda à partager →"}
          </button>
        </form>
      )}
    </div>
  );
}
