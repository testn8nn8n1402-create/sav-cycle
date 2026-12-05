"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { formatDayShort } from "@/lib/dates";
import { getFormat, type ChallengeFormat } from "@/lib/defis/formats";
import { fill } from "@/lib/defis/kit";
import type { ChallengeView } from "@/lib/defis/types";

export function ParticipateForm({ id }: { id: string }) {
  const [view, setView] = useState<ChallengeView | null>(null);
  const [from, setFrom] = useState("");
  const [text, setText] = useState("");
  const [practical, setPractical] = useState("");
  const [preferredDay, setPreferredDay] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<ChallengeView>(`/api/defis/${id}`)
      .then(setView)
      .catch((e) => setError((e as Error).message));
  }, [id]);

  if (!view) {
    return <main className="container narrow">{error ? <p className="error">{error}</p> : <p className="muted">Chargement…</p>}</main>;
  }

  const c = view.challenge;
  const format = getFormat(c.formatId) as ChallengeFormat;
  const base = { creator: c.creatorName, total: c.days, n: 1 };
  const onePerDay = format.maxPerDay === 1 && format.mode === "demandes";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/api/defis/${id}/entries`, { body: { from, text, practical, preferredDay: preferredDay || null } });
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <main className="container narrow">
        <div className="card stack" style={{ marginTop: "2rem", textAlign: "center" }}>
          <div style={{ fontSize: "3rem" }}>{format.emoji}</div>
          <h1>C&apos;est envoyé !</h1>
          <p>
            {format.secret
              ? `${c.creatorName} ne verra ta surprise que le jour J. Prépare-toi à être filmé·e 😉`
              : `${c.creatorName} va devoir s'y plier. Tu seras peut-être dans la vidéo 😉`}
          </p>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link className="btn secondary" href={`/d/${id}`}>
              Voir l&apos;agenda
            </Link>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                setSent(false);
                setText("");
                setPractical("");
              }}
            >
              Envoyer une autre idée
            </button>
          </div>
          <Link href="/grands-defis" className="small">
            Moi aussi je veux lancer un défi →
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="container narrow">
      <section className="hero" style={{ paddingTop: "0.5rem", paddingBottom: "1rem" }}>
        <span className="badge" style={{ background: format.colors[0], color: "#fff" }}>
          {format.emoji} {format.name}
        </span>
        <h1>{fill(format.askTitle, base)}</h1>
        <p>{fill(format.rule, base)}</p>
      </section>
      <form className="card stack" onSubmit={submit}>
        <label className="field">
          Ton prénom
          <input type="text" value={from} onChange={(e) => setFrom(e.target.value)} required maxLength={40} placeholder="Léa" />
        </label>
        <label className="field">
          {format.askLabel}
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            required={format.mode === "demandes"}
            maxLength={format.mode === "tirage" ? 200 : 280}
            placeholder={format.askPlaceholder}
          />
        </label>
        {format.practicalLabel && (
          <label className="field">
            {format.practicalLabel}
            <input type="text" value={practical} onChange={(e) => setPractical(e.target.value)} maxLength={160} placeholder="Ex : rdv 18h devant chez moi, tenue chaude" />
          </label>
        )}
        {format.mode === "demandes" && (
          <label className="field">
            {onePerDay ? "Choisis ton jour" : "Un jour en particulier ? (optionnel)"}
            <select value={preferredDay} onChange={(e) => setPreferredDay(e.target.value)} required={onePerDay}>
              <option value="">{onePerDay ? "— choisir —" : "Peu importe"}</option>
              {view.agenda.map((d) => {
                const full = d.entries.length >= format.maxPerDay;
                return (
                  <option key={d.day} value={d.day} disabled={onePerDay && full}>
                    {format.id === "avent-humain" ? "Case" : "Jour"} {d.index} · {formatDayShort(d.day)}
                    {full ? " (complet)" : d.entries.length ? ` (${d.entries.length} demande${d.entries.length > 1 ? "s" : ""})` : ""}
                  </option>
                );
              })}
            </select>
          </label>
        )}
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={busy}>
          {busy ? "Envoi…" : format.mode === "tirage" ? "Entrer dans la roue 🎰" : "Envoyer ma demande"}
        </button>
        <p className="small muted">
          Pas de demande dangereuse, illégale ou qui coûte cher : {c.creatorName} pourra la refuser. En participant, tu acceptes
          d&apos;apparaître peut-être dans une vidéo ; tu peux toujours demander à ne pas être filmé·e.
        </p>
      </form>
    </main>
  );
}
