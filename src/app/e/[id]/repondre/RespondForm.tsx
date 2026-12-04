"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DayGrid } from "@/components/DayGrid";
import { api, meKey, readLocal, takeAdminToken, writeLocal } from "@/lib/client";
import { formatDayShort } from "@/lib/dates";
import type { EventView, PublicParticipant } from "@/lib/planner/types";
import type { DayMark } from "@/lib/scheduler/types";

interface Me {
  participantId: string;
  token: string;
}

interface WriteResponse {
  participantId: string;
  token: string;
  imported: number | null;
  view: EventView;
}

type Tab = "google" | "lien" | "fichier";

const NEXT_MARK: Record<string, DayMark | undefined> = {
  none: "off",
  off: "maybe",
  maybe: "ideal",
  ideal: undefined,
};

const MARK_SUB: Record<DayMark, string> = { off: "✕", maybe: "~", ideal: "⭐" };

const GOOGLE_MESSAGES: Record<string, { ok: boolean; text: string }> = {
  ok: { ok: true, text: "✓ Google Agenda connecté ! Vos créneaux occupés ont été pris en compte (sans le détail des rendez-vous)." },
  annule: { ok: false, text: "Connexion Google annulée." },
  expire: { ok: false, text: "La connexion a expiré, réessayez." },
  erreur: { ok: false, text: "Google n'a pas pu fournir vos disponibilités. Essayez le lien iCal ou cochez vos dates." },
};

export function RespondForm({ id }: { id: string }) {
  const [view, setView] = useState<EventView | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [forId, setForId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [claimId, setClaimId] = useState<string | null>(null);
  const [identityDone, setIdentityDone] = useState(false);
  const [marks, setMarks] = useState<Record<string, DayMark>>({});
  const [tab, setTab] = useState<Tab>("lien");
  const [calendarUrl, setCalendarUrl] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const headers = useCallback(
    (): Record<string, string> => (adminToken ? { "x-admin-token": adminToken } : {}),
    [adminToken],
  );

  useEffect(() => {
    const token = takeAdminToken("event", id);
    setAdminToken(token);
    const params = new URLSearchParams(window.location.search);
    const pour = params.get("pour");
    const google = params.get("google");
    if (google && GOOGLE_MESSAGES[google]) setMessage(GOOGLE_MESSAGES[google]);
    if (google) window.history.replaceState(null, "", window.location.pathname + (pour ? `?pour=${pour}` : ""));

    api<EventView>(`/api/events/${id}`, { headers: token ? { "x-admin-token": token } : {} })
      .then((v) => {
        setView(v);
        if (v.googleEnabled) setTab("google");
        const stored = readLocal<Me>(meKey("event", id));
        const target = pour && v.isAdmin ? v.participants.find((p) => p.id === pour) : null;
        if (target) {
          setForId(target.id);
          setName(target.name);
          setMarks(target.marks);
          setIdentityDone(true);
        } else if (stored) {
          const mine = v.participants.find((p) => p.id === stored.participantId);
          if (mine) {
            setMe(stored);
            setName(mine.name);
            setMarks(mine.marks);
            setIdentityDone(true);
          }
        }
      })
      .catch((e) => setMessage({ ok: false, text: (e as Error).message }));
  }, [id]);

  const editingId = forId ?? me?.participantId ?? claimId ?? null;
  const current: PublicParticipant | undefined = view?.participants.find((p) => p.id === editingId);

  function identityPayload() {
    if (forId) return { participantId: forId };
    if (me) return { participantId: me.participantId, token: me.token };
    if (claimId) return { participantId: claimId, claim: true, name };
    return { name };
  }

  async function write(extra: Record<string, unknown>): Promise<WriteResponse> {
    const res = await api<WriteResponse>(`/api/events/${id}/participants`, {
      body: { ...identityPayload(), ...extra },
      headers: headers(),
    });
    if (!forId) {
      const mine = { participantId: res.participantId, token: res.token };
      writeLocal(meKey("event", id), mine);
      setMe(mine);
      setClaimId(null);
    }
    setView(res.view);
    return res;
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const importUrl = () =>
    run(async () => {
      const res = await write({ calendarUrl });
      setCalendarUrl("");
      setMessage({ ok: true, text: `✓ Agenda importé : ${res.imported} créneau(x) occupé(s) trouvé(s) sur la période. Les détails ne sont pas conservés.` });
    });

  const importFile = (file: File) =>
    run(async () => {
      if (file.size > 8 * 1024 * 1024) throw new Error("Fichier trop volumineux (8 Mo max).");
      const res = await write({ icsText: await file.text(), fileName: file.name });
      setMessage({ ok: true, text: `✓ Fichier importé : ${res.imported} créneau(x) occupé(s) trouvé(s) sur la période.` });
    });

  const connectGoogle = () =>
    run(async () => {
      let ident = me;
      if (!ident) {
        const res = await write({});
        ident = { participantId: res.participantId, token: res.token };
      }
      const { url } = await api<{ url: string }>("/api/google/start", {
        body: { eventId: id, participantId: ident.participantId, token: ident.token },
      });
      window.location.href = url;
    });

  const removeSource = (sourceId: string) => run(async () => void (await write({ removeSourceId: sourceId })));

  const save = () =>
    run(async () => {
      await write({ marks, name });
      setSaved(true);
      setMessage({ ok: true, text: "✓ Merci ! Vos disponibilités sont enregistrées." });
    });

  if (!view) {
    return (
      <main className="container narrow">
        {message ? <p className="error">{message.text}</p> : <p className="muted">Chargement…</p>}
      </main>
    );
  }

  const s = view.event.settings;
  const placeholders = view.participants.filter((p) => !p.responded && p.addedBy === "organizer");

  if (!identityDone) {
    return (
      <main className="container narrow">
        <section className="hero" style={{ paddingTop: "0.5rem" }}>
          <span className="badge">{view.event.organizerName} vous invite</span>
          <h1>{s.title}</h1>
          <p>
            Dites quand vous êtes disponible entre le {formatDayShort(s.windowStart)} et le {formatDayShort(s.windowEnd)}. Ça prend 30
            secondes.
          </p>
        </section>
        <div className="card stack">
          <h2>Qui êtes-vous ?</h2>
          {placeholders.length > 0 && (
            <>
              <p className="muted small">Touchez votre prénom :</p>
              <div className="row">
                {placeholders.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`chip ${claimId === p.id ? "on" : ""}`}
                    onClick={() => {
                      setClaimId(p.id);
                      setName(p.name);
                    }}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <p className="muted small">…ou écrivez-le :</p>
            </>
          )}
          <input
            type="text"
            placeholder="Votre prénom (ou « Famille Martin »)"
            value={name}
            maxLength={40}
            onChange={(e) => {
              setName(e.target.value);
              setClaimId(null);
            }}
          />
          <button type="button" disabled={!name.trim()} onClick={() => setIdentityDone(true)}>
            Continuer →
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="container narrow">
      <section className="hero" style={{ paddingTop: "0.5rem", paddingBottom: "0.75rem" }}>
        <span className="badge">{forId ? `Vous remplissez pour ${name}` : `Bonjour ${name} 👋`}</span>
        <h1>{s.title}</h1>
        <p>Deux façons (cumulables) : connecter votre agenda, et/ou toucher les jours dans le calendrier.</p>
      </section>

      {message && <p className={message.ok ? "success" : "error"}>{message.text}</p>}

      <div className="card stack">
        <h2>1. Connecter un agenda <span className="muted small">(conseillé)</span></h2>
        <div className="tabs">
          {view.googleEnabled && (
            <button type="button" className={tab === "google" ? "on" : ""} onClick={() => setTab("google")}>
              Google (1 clic)
            </button>
          )}
          <button type="button" className={tab === "lien" ? "on" : ""} onClick={() => setTab("lien")}>
            Lien d&apos;agenda
          </button>
          <button type="button" className={tab === "fichier" ? "on" : ""} onClick={() => setTab("fichier")}>
            Fichier .ics
          </button>
        </div>

        {tab === "google" && view.googleEnabled && (
          <div className="stack">
            <p className="small muted">
              Tribu voit uniquement vos plages « occupé », jamais le titre ni le contenu de vos rendez-vous. L&apos;accès est
              supprimé juste après la lecture.
            </p>
            <button type="button" disabled={busy} onClick={connectGoogle}>
              {busy ? "Connexion…" : "Connecter mon Google Agenda"}
            </button>
          </div>
        )}

        {tab === "lien" && (
          <div className="stack">
            <input
              type="url"
              placeholder="https://calendar.google.com/calendar/ical/…/basic.ics ou webcal://…"
              value={calendarUrl}
              onChange={(e) => setCalendarUrl(e.target.value)}
            />
            <button type="button" disabled={busy || !calendarUrl.trim()} onClick={importUrl}>
              {busy ? "Lecture de l'agenda…" : "Importer mon agenda"}
            </button>
            <details className="howto">
              <summary>Où trouver ce lien ? (Google)</summary>
              <ol className="small">
                <li>Sur ordinateur, ouvrez calendar.google.com</li>
                <li>⚙️ Paramètres → dans la colonne de gauche, cliquez sur votre agenda</li>
                <li>Section « Intégrer l&apos;agenda » → copiez l&apos;« Adresse secrète au format iCal »</li>
              </ol>
            </details>
            <details className="howto">
              <summary>Où trouver ce lien ? (iPhone / Apple)</summary>
              <ol className="small">
                <li>App Calendrier → « Calendriers » → ⓘ à côté de votre calendrier iCloud</li>
                <li>Activez « Calendrier public » puis « Partager le lien » → Copier</li>
              </ol>
            </details>
            <details className="howto">
              <summary>Où trouver ce lien ? (Outlook)</summary>
              <ol className="small">
                <li>Outlook sur le web → ⚙️ Paramètres → Calendrier → Calendriers partagés</li>
                <li>« Publier un calendrier » → choisissez « Peut afficher quand je suis occupé » → copiez le lien ICS</li>
              </ol>
            </details>
            <p className="small muted">🔒 Le lien est lu une seule fois et n&apos;est pas enregistré ; seules les plages occupées sont gardées.</p>
          </div>
        )}

        {tab === "fichier" && (
          <div className="stack">
            <p className="small muted">Exportez votre agenda en .ics (Google : Paramètres → Importer et exporter → Exporter).</p>
            <input
              type="file"
              accept=".ics,text/calendar"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importFile(f);
                e.target.value = "";
              }}
            />
          </div>
        )}

        {current && current.sources.length > 0 && (
          <div className="stack" style={{ gap: 4 }}>
            <span className="small" style={{ fontWeight: 700 }}>Agendas connectés :</span>
            {current.sources.map((src) => (
              <div key={src.id} className="row small">
                <span>📅 {src.label} · mis à jour le {new Date(src.syncedAt).toLocaleDateString("fr-FR")}</span>
                <button type="button" className="small ghost" onClick={() => removeSource(src.id)} disabled={busy}>
                  Retirer
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card stack">
        <h2>2. Précisez à la main</h2>
        <p className="small muted">
          Touchez un jour pour changer : ✕ pas dispo → ~ si vraiment il faut → ⭐ idéal pour moi → normal.
          {current?.sources.length ? " Les couleurs de fond viennent de votre agenda." : ""}
        </p>
        <div className="legend">
          <span>✕ pas dispo</span>
          <span>~ si besoin</span>
          <span>⭐ idéal</span>
          <span>🎯 souhaité par l&apos;organisateur</span>
        </div>
        {current?.sources.length ? (
          <div className="legend">
            <span><i style={{ background: "var(--free-soft)" }} />libre d&apos;après l&apos;agenda</span>
            <span><i style={{ background: "var(--partial-soft)" }} />un peu pris</span>
            <span><i style={{ background: "var(--busy-soft)" }} />occupé</span>
          </div>
        ) : null}
        <DayGrid
          start={s.windowStart}
          end={s.windowEnd}
          onClick={(d) => {
            setSaved(false);
            setMarks((m) => {
              const next = { ...m };
              const after = NEXT_MARK[m[d] ?? "none"];
              if (after) next[d] = after;
              else delete next[d];
              return next;
            });
          }}
          className={(d) => {
            if (s.excludedDates.includes(d)) return "out";
            if (marks[d]) return `m-${marks[d]}`;
            const st = current?.sources.length ? current.days[d]?.status : null;
            return st ? `s-${st}` : "";
          }}
          sub={(d) => (marks[d] ? MARK_SUB[marks[d]] : s.idealDates.includes(d) ? "🎯" : null)}
          title={(d) => (s.excludedDates.includes(d) ? "Date exclue par l'organisateur" : formatDayShort(d))}
        />
        {s.excludedDates.length > 0 && <p className="small muted">Les jours grisés sont déjà exclus par l&apos;organisateur.</p>}
        <button type="button" disabled={busy} onClick={save}>
          {busy ? "Enregistrement…" : saved ? "✓ Enregistré" : "Enregistrer mes disponibilités"}
        </button>
        {saved && (
          <Link href={`/e/${id}`} className="btn secondary">
            Voir la meilleure date →
          </Link>
        )}
      </div>
    </main>
  );
}
