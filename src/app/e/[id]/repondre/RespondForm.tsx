"use client";

import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { DateTile } from "@/components/DateTile";
import { useCallback, useEffect, useState } from "react";
import { api, meKey, readLocal, takeAdminToken, writeLocal } from "@/lib/client";
import { platform } from "@/lib/platform";
import { capitalize } from "@/lib/scheduler/engine";
import { eachDay, formatDayLong, formatDayShort } from "@/lib/dates";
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

type Answer = "oui" | "peut" | "non";

const ANSWERS: { value: Answer; label: string }[] = [
  { value: "oui", label: "Oui" },
  { value: "peut", label: "Peut-être" },
  { value: "non", label: "Non" },
];

function answerOf(mark: DayMark | undefined): Answer | null {
  if (mark === "off") return "non";
  if (mark === "maybe") return "peut";
  if (mark === "ideal") return "oui";
  return null;
}

const GOOGLE_MESSAGES: Record<string, { ok: boolean; text: string }> = {
  ok: { ok: true, text: "✓ Google Agenda connecté ! Vos créneaux occupés ont été pris en compte (sans le détail des rendez-vous)." },
  annule: { ok: false, text: "Connexion Google annulée." },
  expire: { ok: false, text: "La connexion a expiré, réessayez." },
  erreur: { ok: false, text: "Google n'a pas pu fournir vos disponibilités. Essayez le lien iCal ou cochez vos dates." },
};

function toAnswers(marks: Record<string, DayMark>): Record<string, Answer> {
  const out: Record<string, Answer> = {};
  for (const [day, m] of Object.entries(marks)) {
    const a = answerOf(m);
    if (a) out[day] = a;
  }
  return out;
}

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
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [typing, setTyping] = useState(false);

  const headers = useCallback(
    (): Record<string, string> => (adminToken ? { "x-admin-token": adminToken } : {}),
    [adminToken],
  );

  useEffect(() => {
    const token = takeAdminToken("event", id);
    setAdminToken(token);
    const params = platform.search();
    const pour = params.get("pour");
    const google = params.get("google");
    if (google && GOOGLE_MESSAGES[google]) setMessage(GOOGLE_MESSAGES[google]);
    if (google) {
      params.delete("google");
      platform.replaceSearch(params);
    }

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
          setAnswers(toAnswers(target.marks));
          setIdentityDone(true);
        } else if (stored) {
          const mine = v.participants.find((p) => p.id === stored.participantId);
          if (mine) {
            setMe(stored);
            setName(mine.name);
            setMarks(mine.marks);
            setAnswers(toAnswers(mine.marks));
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
      platform.redirect(url);
    });

  const removeSource = (sourceId: string) => run(async () => void (await write({ removeSourceId: sourceId })));

  function setAnswer(day: string, value: Answer) {
    setAnswers((a) => ({ ...a, [day]: value }));
  }

  const save = () =>
    run(async () => {
      const next: Record<string, DayMark> = {};
      for (const [day, a] of Object.entries(answers)) {
        if (a === "non") next[day] = "off";
        else if (a === "peut") next[day] = "maybe";
        else if (marks[day] === "ideal") next[day] = "ideal";
      }
      await write({ marks: next, name });
      setMarks(next);
      setSaved(true);
      if (typeof window !== "undefined") window.scrollTo({ top: 0 });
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
  const days = eachDay(s.windowStart, s.windowEnd).filter((d) => !s.excludedDates.includes(d));
  const answeredCount = days.filter((d) => answers[d]).length;

  if (!identityDone) {
    return (
      <main className="container narrow">
        <section className="hero simple">
          <p className="kicker">
            <Avatar name={view.event.organizerName} size="sm" />
            {view.event.organizerName} vous invite
          </p>
          <h1>{s.title}</h1>
          <p>
            Dites quels jours vous pouvez venir, entre le {formatDayLong(s.windowStart)} et le {formatDayLong(s.windowEnd)}. Ça prend une
            minute.
          </p>
        </section>
        <div className="card stack">
          <h2>Qui êtes-vous ?</h2>
          {placeholders.length > 0 && !typing && (
            <>
              <p className="muted">Touchez votre prénom :</p>
              <div className="name-list">
                {placeholders.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="name-button"
                    onClick={() => {
                      setClaimId(p.id);
                      setName(p.name);
                      setIdentityDone(true);
                    }}
                  >
                    <Avatar name={p.name} />
                    {p.name}
                    <span className="go" aria-hidden>
                      ›
                    </span>
                  </button>
                ))}
              </div>
              <button type="button" className="ghost" onClick={() => setTyping(true)}>
                Je ne suis pas dans la liste
              </button>
            </>
          )}
          {(placeholders.length === 0 || typing) && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) setIdentityDone(true);
              }}
            >
              <label className="field">
                Votre prénom
                <input
                  type="text"
                  placeholder="Ex. Sam, ou « Famille Martin »"
                  value={name}
                  maxLength={40}
                  autoFocus
                  onChange={(e) => {
                    setName(e.target.value);
                    setClaimId(null);
                  }}
                />
              </label>
              <button type="submit" className="big" disabled={!name.trim()}>
                Continuer
              </button>
            </form>
          )}
        </div>
      </main>
    );
  }

  if (saved) {
    return (
      <main className="container narrow">
        <div className="card stack done-card">
          <div className="done-emoji" aria-hidden>
            🎉
          </div>
          <h1>Merci {name} !</h1>
          <p>Vos réponses sont envoyées à {view.event.organizerName}. Vous pouvez fermer cette page.</p>
          <Link href={`/e/${id}`} className="btn big">
            Voir le meilleur jour
          </Link>
          <button type="button" className="ghost" onClick={() => setSaved(false)}>
            Modifier mes réponses
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="container narrow">
      <section className="hero simple">
        <p className="kicker">
          <Avatar name={name} size="sm" />
          {forId ? `Vous répondez pour ${name}` : `Bonjour ${name} 👋`}
        </p>
        <h1>{s.title}</h1>
        <p>Pour chaque jour, touchez Oui, Peut-être ou Non.</p>
      </section>

      {message && <p className={message.ok ? "success" : "error"}>{message.text}</p>}

      <section className="stack">
        <div className="section-head">
          <h2>Pouvez-vous venir ?</h2>
          <button
            type="button"
            className="small secondary"
            onClick={() => setAnswers((a) => Object.fromEntries(days.map((d) => [d, a[d] ?? "oui"])))}
          >
            Oui partout
          </button>
        </div>
        <div className="day-list">
          {days.map((d) => {
            const fromCalendar = current?.sources.length ? current.days[d]?.status : null;
            return (
              <div key={d} className={`day-row ${answers[d] ? `a-${answers[d]}` : ""}`}>
                <div className="day-head">
                  <DateTile day={d} />
                  <div className="day-name">
                    <strong>{capitalize(formatDayLong(d))}</strong>
                    {s.idealDates.includes(d) && <span className="hint">🎯 le jour souhaité</span>}
                    {fromCalendar === "busy" && !answers[d] && <span className="hint">📅 occupé dans votre agenda</span>}
                    {fromCalendar === "partial" && !answers[d] && <span className="hint">📅 un rendez-vous ce jour-là</span>}
                  </div>
                </div>
                <div className="answer-buttons" role="group" aria-label={formatDayShort(d)}>
                  {ANSWERS.map((a) => (
                    <button
                      key={a.value}
                      type="button"
                      className={`answer ${a.value} ${answers[d] === a.value ? "on" : ""}`}
                      aria-pressed={answers[d] === a.value}
                      onClick={() => setAnswer(d, a.value)}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="sticky-save">
        <button type="button" className="big" disabled={busy} onClick={save}>
          {busy ? "Envoi…" : "Envoyer mes réponses"}
        </button>
        <span className="hint">
          {answeredCount}/{days.length} jours répondus ·{" "}
          {current?.sources.length ? "les autres suivent votre agenda" : "les jours sans réponse comptent comme « Oui »"}
        </span>
      </div>

      <details className="card more">
        <summary>📅 Importer mon agenda (facultatif)</summary>
        <div className="stack" style={{ marginTop: 12 }}>
          <p className="muted small">
            Tribu regarde seulement si vous êtes occupé, jamais le contenu de vos rendez-vous.
          </p>
          <div className="tabs">
            {view.googleEnabled && (
              <button type="button" className={tab === "google" ? "on" : ""} onClick={() => setTab("google")}>
                Google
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
            <button type="button" disabled={busy} onClick={connectGoogle}>
              {busy ? "Connexion…" : "Connecter mon Google Agenda"}
            </button>
          )}

          {tab === "lien" && (
            <div className="stack">
              <input
                type="url"
                placeholder="Collez ici le lien de votre agenda (https://… ou webcal://…)"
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
                <summary>Où trouver ce lien ? (iPhone)</summary>
                <ol className="small">
                  <li>App Calendrier → « Calendriers » → ⓘ à côté de votre calendrier iCloud</li>
                  <li>Activez « Calendrier public » puis « Partager le lien » → Copier</li>
                </ol>
              </details>
              <details className="howto">
                <summary>Où trouver ce lien ? (Outlook)</summary>
                <ol className="small">
                  <li>Outlook sur le web → ⚙️ Paramètres → Calendrier → Calendriers partagés</li>
                  <li>« Publier un calendrier » → « Peut afficher quand je suis occupé » → copiez le lien ICS</li>
                </ol>
              </details>
            </div>
          )}

          {tab === "fichier" && (
            <div className="stack">
              <p className="small muted" style={{ margin: 0 }}>
                Exportez votre agenda en fichier .ics (Google : Paramètres → Importer et exporter → Exporter).
              </p>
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
              <span className="small" style={{ fontWeight: 700 }}>
                Agendas importés :
              </span>
              {current.sources.map((src) => (
                <div key={src.id} className="source-row small">
                  <span>
                    📅 {src.label} · le {new Date(src.syncedAt).toLocaleDateString("fr-FR")}
                  </span>
                  <button type="button" className="small ghost" onClick={() => removeSource(src.id)} disabled={busy}>
                    Retirer
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </details>
    </main>
  );
}
