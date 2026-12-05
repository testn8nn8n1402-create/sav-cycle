"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { MonthCalendar } from "@/components/MonthCalendar";
import { api, meKey, readLocal, takeAdminToken, writeLocal } from "@/lib/client";
import { eachDay, formatDayLong, formatWindow, weekday } from "@/lib/dates";
import { platform } from "@/lib/platform";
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

const GOOGLE_MESSAGES: Record<string, { ok: boolean; text: string }> = {
  ok: { ok: true, text: "Google Agenda est connecté. Les jours où vous êtes libre sont cochés : vérifiez puis envoyez." },
  annule: { ok: false, text: "Connexion Google annulée." },
  expire: { ok: false, text: "La connexion a expiré, réessayez." },
  erreur: { ok: false, text: "Google n'a pas pu donner vos disponibilités. Cochez simplement vos jours libres." },
};

/** Les jours déjà cochés : ceux où la personne a dit oui, ou que son agenda donne libres. */
function picked(p: PublicParticipant | undefined, days: string[]): string[] {
  if (!p || (!p.responded && p.sources.length === 0)) return [];
  return days.filter((d) => p.days[d]?.status === "free" || p.marks[d] === "maybe");
}

export function RespondForm({ id }: { id: string }) {
  const [view, setView] = useState<EventView | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [forId, setForId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [claimId, setClaimId] = useState<string | null>(null);
  const [identityDone, setIdentityDone] = useState(false);
  const [typing, setTyping] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>("lien");
  const [calendarUrl, setCalendarUrl] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const headers = useCallback((): Record<string, string> => (adminToken ? { "x-admin-token": adminToken } : {}), [adminToken]);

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
        const days = eachDay(v.event.settings.windowStart, v.event.settings.windowEnd);
        const stored = readLocal<Me>(meKey("event", id));
        const target = pour && v.isAdmin ? v.participants.find((p) => p.id === pour) : null;
        if (target) {
          setForId(target.id);
          setName(target.name);
          setSelected(picked(target, days));
          setIdentityDone(true);
        } else if (stored) {
          const mine = v.participants.find((p) => p.id === stored.participantId);
          if (mine) {
            setMe(stored);
            setName(mine.name);
            setSelected(picked(mine, days));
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

  /** Après un import d'agenda : on coche les jours libres, la personne n'a plus qu'à vérifier. */
  function afterImport(res: WriteResponse, label: string) {
    const s = res.view.event.settings;
    const p = res.view.participants.find((x) => x.id === res.participantId);
    if (p) setSelected(eachDay(s.windowStart, s.windowEnd).filter((d) => p.days[d]?.status === "free"));
    setMessage({ ok: true, text: `${label} : les jours où vous êtes libre sont cochés. Vérifiez, puis envoyez.` });
  }

  const importUrl = () =>
    run(async () => {
      const res = await write({ calendarUrl });
      setCalendarUrl("");
      afterImport(res, "Agenda importé");
    });

  const importFile = (file: File) =>
    run(async () => {
      if (file.size > 8 * 1024 * 1024) throw new Error("Fichier trop volumineux (8 Mo au maximum).");
      const res = await write({ icsText: await file.text(), fileName: file.name });
      afterImport(res, "Fichier importé");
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

  if (!view) {
    return (
      <main className="container narrow">
        {message ? <p className="error">{message.text}</p> : <p className="muted">Chargement…</p>}
      </main>
    );
  }

  const s = view.event.settings;
  const days = eachDay(s.windowStart, s.windowEnd).filter((d) => !s.excludedDates.includes(d));

  const save = () =>
    run(async () => {
      // Un jour coché = libre. Un jour non coché = pas libre. Rien d'autre à remplir.
      const marks: Record<string, DayMark> = {};
      for (const d of days) marks[d] = selected.includes(d) ? (current?.marks[d] === "ideal" ? "ideal" : "yes") : "off";
      await write({ marks, name });
      setSaved(true);
      window.scrollTo({ top: 0 });
    });

  const toggle = (d: string) => setSelected((l) => (l.includes(d) ? l.filter((x) => x !== d) : [...l, d]));
  const weekends = days.filter((d) => weekday(d) === 0 || weekday(d) === 6);
  const placeholders = view.participants.filter((p) => !p.responded && p.addedBy === "organizer");

  if (!identityDone) {
    return (
      <main className="container narrow">
        <section className="hero simple">
          <div className="byline" style={{ margin: "0 0 12px" }}>
            <Avatar name={view.event.organizerName} size="sm" />
            <span>{view.event.organizerName} vous invite</span>
          </div>
          <h1>{s.title}</h1>
          <p>Cochez les jours où vous pouvez venir, {formatWindow(s.windowStart, s.windowEnd)}. Ça prend une minute.</p>
        </section>

        <h2 style={{ marginBottom: 12 }}>Qui êtes-vous&nbsp;?</h2>
        {placeholders.length > 0 && !typing && (
          <>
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
                  <Icon name="chevron" size={18} />
                </button>
              ))}
            </div>
            <button type="button" className="ghost" style={{ marginTop: 8 }} onClick={() => setTyping(true)}>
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
      </main>
    );
  }

  if (saved) {
    const n = selected.length;
    return (
      <main className="container narrow">
        <div className="done-card">
          <div className="done-mark" aria-hidden>
            <Icon name="check" />
          </div>
          <h1 style={{ marginBottom: 10 }}>Merci {name}&nbsp;!</h1>
          <p>
            {n === 0
              ? `${view.event.organizerName} saura qu'aucun jour ne vous va.`
              : `${n} jour${n > 1 ? "s" : ""} envoyé${n > 1 ? "s" : ""} à ${view.event.organizerName}.`}{" "}
            Vous pouvez fermer cette page.
          </p>
          <div className="actions" style={{ marginTop: 20 }}>
            <Link href={`/e/${id}`} className="btn big">
              Voir le meilleur jour
            </Link>
            <button type="button" className="secondary" onClick={() => setSaved(false)}>
              Modifier mes jours
            </button>
          </div>
        </div>
      </main>
    );
  }

  const n = selected.length;
  return (
    <main className="container narrow">
      <section className="hero simple" style={{ paddingBottom: 16 }}>
        <div className="byline" style={{ margin: "0 0 12px" }}>
          <Avatar name={name} size="sm" />
          <span>{forId ? `Vous répondez pour ${name}` : `Bonjour ${name}`}</span>
        </div>
        <h1>{s.title}</h1>
        <p>Touchez les jours où vous pouvez venir. Les autres jours comptent comme «&nbsp;non&nbsp;».</p>
      </section>

      {message && <p className={message.ok ? "success" : "error"}>{message.text}</p>}

      <MonthCalendar
        start={s.windowStart}
        end={s.windowEnd}
        day={(d) => ({ on: selected.includes(d), dot: s.idealDates.includes(d) })}
        onPick={toggle}
        pickLabel={(d, st) => `${formatDayLong(d)}${st.on ? ", je peux venir" : ""}`}
      />
      {s.idealDates.length > 0 && (
        <div className="cal-legend">
          <span>
            <i className="dot" />
            Jour souhaité par {view.event.organizerName}
          </span>
        </div>
      )}

      <div className="quick">
        <button type="button" className="small secondary" onClick={() => setSelected(days)}>
          Tout cocher
        </button>
        {weekends.length > 0 && weekends.length < days.length && (
          <button type="button" className="small secondary" onClick={() => setSelected((l) => [...new Set([...l, ...weekends])])}>
            Les week-ends
          </button>
        )}
        {n > 0 && (
          <button type="button" className="small ghost" onClick={() => setSelected([])}>
            Tout effacer
          </button>
        )}
      </div>

      <div className="sticky-save">
        <span className="count-line" aria-live="polite">
          <strong>{n === 0 ? "Aucun jour coché" : `${n} jour${n > 1 ? "s" : ""} coché${n > 1 ? "s" : ""}`}</strong>
          {n === 0 ? "Touchez vos jours libres" : "Les autres jours : non"}
        </span>
        <button type="button" disabled={busy} onClick={save}>
          {busy ? "Envoi…" : "Envoyer"}
        </button>
      </div>

      <details className="card more" style={{ marginTop: 28 }}>
        <summary>Cocher à partir de mon agenda</summary>
        <div className="stack" style={{ marginTop: 8 }}>
          <p className="muted small" style={{ margin: 0 }}>
            Tribu regarde seulement si vous êtes occupé, jamais le contenu de vos rendez-vous. Les jours libres sont cochés pour vous.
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
                aria-label="Lien de votre agenda"
                placeholder="https://… ou webcal://…"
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
                  <li>Paramètres, puis votre agenda dans la colonne de gauche</li>
                  <li>« Intégrer l&apos;agenda » : copiez l&apos;« Adresse secrète au format iCal »</li>
                </ol>
              </details>
              <details className="howto">
                <summary>Où trouver ce lien ? (iPhone)</summary>
                <ol className="small">
                  <li>App Calendrier, « Calendriers », puis le (i) à côté de votre calendrier iCloud</li>
                  <li>Activez « Calendrier public », puis « Partager le lien » et Copier</li>
                </ol>
              </details>
              <details className="howto">
                <summary>Où trouver ce lien ? (Outlook)</summary>
                <ol className="small">
                  <li>Outlook sur le web : Paramètres, Calendrier, Calendriers partagés</li>
                  <li>« Publier un calendrier », « Peut afficher quand je suis occupé », puis copiez le lien ICS</li>
                </ol>
              </details>
            </div>
          )}

          {tab === "fichier" && (
            <div className="stack">
              <p className="small muted" style={{ margin: 0 }}>
                Exportez votre agenda en fichier .ics (Google : Paramètres, Importer et exporter, Exporter).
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
                Agendas importés
              </span>
              {current.sources.map((src) => (
                <div key={src.id} className="source-row small">
                  <span>
                    {src.label}, le {new Date(src.syncedAt).toLocaleDateString("fr-FR")}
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
