"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CopyButton } from "@/components/CopyButton";
import { api, takeAdminToken, whatsappLink } from "@/lib/client";
import { platform } from "@/lib/platform";
import { googleCalendarLink } from "@/lib/calendar/export";
import { addDays, eachDay, formatDayShort, formatRange, weekday, WEEKDAY_LABELS } from "@/lib/dates";
import { capitalize, describeCandidate, listFr } from "@/lib/scheduler/engine";
import type { EventView, PublicParticipant } from "@/lib/planner/types";
import { SLOT_PRESETS, type Candidate, type Importance } from "@/lib/scheduler/types";

const IMPORTANCE_LABEL: Record<Importance, string> = {
  indispensable: "Indispensable",
  important: "Important",
  bonus: "Si possible",
};

function slotLabel(view: EventView): string {
  const s = view.event.settings.slot;
  if (s.kind === "custom") return `de ${s.start} à ${s.end}`;
  return SLOT_PRESETS[s.kind].label.toLowerCase();
}

function PeopleChips({ c }: { c: Candidate }) {
  return (
    <div className="row">
      {c.verdicts.map((v) => (
        <span key={v.participantId} className={`chip ${v.status}`} title={v.reason ?? undefined}>
          {v.status === "free" ? "✓" : v.status === "partial" ? "~" : "✕"} {v.name}
        </span>
      ))}
    </div>
  );
}

function Meter({ value }: { value: number }) {
  return (
    <div className="meter" aria-label={`${Math.round(value * 100)} % de présence`}>
      <div style={{ width: `${Math.round(value * 100)}%` }} />
    </div>
  );
}

export function EventDashboard({ id }: { id: string }) {
  const [view, setView] = useState<EventView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [isNew, setIsNew] = useState(false);
  const [newName, setNewName] = useState("");
  const [newImportance, setNewImportance] = useState<Importance>("important");

  const headers = useCallback(
    (): Record<string, string> => (adminToken ? { "x-admin-token": adminToken } : {}),
    [adminToken],
  );

  useEffect(() => {
    const token = takeAdminToken("event", id);
    setAdminToken(token);
    setOrigin(platform.origin());
    const params = platform.search();
    if (params.get("nouveau")) {
      setIsNew(true);
      params.delete("nouveau");
      platform.replaceSearch(params);
    }
    api<EventView>(`/api/events/${id}`, { headers: token ? { "x-admin-token": token } : {} })
      .then(setView)
      .catch((e) => setError((e as Error).message));
  }, [id]);

  async function choose(date: string | null) {
    try {
      setView(await api<EventView>(`/api/events/${id}`, { method: "PATCH", body: { chosenStartDate: date }, headers: headers() }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function addPerson(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      const res = await api<{ view: EventView }>(`/api/events/${id}/participants`, {
        body: { name: newName, importance: newImportance },
        headers: headers(),
      });
      setView(res.view);
      setNewName("");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function removePerson(p: PublicParticipant) {
    if (!platform.confirm(`Retirer ${p.name} ?`)) return;
    try {
      setView(await api<EventView>(`/api/events/${id}/participants?pid=${p.id}`, { method: "DELETE", headers: headers() }));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (error && !view) {
    return (
      <main className="container narrow">
        <p className="error">{error}</p>
        <Link href="/planifier">Créer un nouvel événement</Link>
      </main>
    );
  }
  if (!view) {
    return (
      <main className="container narrow">
        <p className="muted">Chargement…</p>
      </main>
    );
  }

  const { event, participants, result, isAdmin } = view;
  const s = event.settings;
  const respondLink = `${origin}/e/${id}/repondre`;
  const adminLink = adminToken ? `${origin}/e/${id}?admin=${adminToken}` : "";
  const inviteText = `${s.title} 🎉\n${event.description ? event.description + "\n" : ""}Dites-nous quand vous êtes dispo (30 secondes, ça peut lire votre agenda Google/Apple) : ${respondLink}`;
  const resultsLink = `${origin}/e/${id}`;
  const details = `${event.description ? event.description + "\n\n" : ""}${resultsLink}`;
  const best = result.best;
  const pendingNames = result.pending.map((p) => p.name);
  const organizerSelf = participants.find((p) => !p.responded && p.name === event.organizerName);
  const days = eachDay(s.windowStart, s.windowEnd);
  const responded = participants.filter((p) => p.responded);
  const pendingPeople = participants.filter((p) => !p.responded);

  return (
    <main className="container">
      <section className="hero" style={{ paddingTop: "0.5rem", paddingBottom: "1rem" }}>
        <span className="badge">Organisé par {event.organizerName}</span>
        <h1>{s.title}</h1>
        <p className="muted small" style={{ fontSize: "0.95rem" }}>
          Entre le {formatDayShort(s.windowStart)} et le {formatDayShort(s.windowEnd)} · {slotLabel(view)}
          {s.durationDays > 1 ? ` · ${s.durationDays} jours` : ""}
          {s.preferredWeekdays.length ? ` · de préférence ${s.preferredWeekdays.map((d) => WEEKDAY_LABELS[d]).join(", ")}` : ""}
        </p>
        {event.description && <p>{event.description}</p>}
      </section>

      {error && <p className="error">{error}</p>}

      {event.chosenStartDate && (
        <div className="card decided stack">
          <span className="badge" style={{ background: "rgba(255,255,255,.2)", color: "#fff", alignSelf: "flex-start" }}>
            C&apos;est décidé
          </span>
          <div className="best-date">
            {capitalize(formatRange(Array.from({ length: s.durationDays }, (_, i) => addDays(event.chosenStartDate!, i))))}
          </div>
          <div className="row">
            <a className="btn small" href={googleCalendarLink(s, event.chosenStartDate, details)} target="_blank" rel="noreferrer">
              + Google Agenda
            </a>
            {platform.icsHref(id, event.chosenStartDate) && (
              <a className="btn small" href={platform.icsHref(id, event.chosenStartDate)!}>
                + Apple / Outlook (.ics)
              </a>
            )}
            <a
              className="btn small"
              href={whatsappLink(`📅 C'est décidé : ${s.title} ${formatRange([event.chosenStartDate])} ! Ajoutez-le à votre agenda : ${resultsLink}`)}
              target="_blank"
              rel="noreferrer"
            >
              Annoncer sur WhatsApp
            </a>
            {isAdmin && (
              <button type="button" className="small" onClick={() => choose(null)}>
                Changer de date
              </button>
            )}
          </div>
        </div>
      )}

      <div className="card stack">
        {isNew && <p className="success">C&apos;est créé ! Envoyez maintenant ce lien à la famille 👇</p>}
        <h2>📣 Le lien à envoyer</h2>
        <div className="share-box">
          <code>{respondLink}</code>
          <CopyButton text={respondLink} />
          <a className="btn small whatsapp" href={whatsappLink(inviteText)} target="_blank" rel="noreferrer">
            Envoyer sur WhatsApp
          </a>
        </div>
        {isAdmin && (
          <details className="howto">
            <summary>🔑 Votre lien organisateur (à garder pour vous)</summary>
            <p className="small muted" style={{ marginTop: 8 }}>
              Il permet de valider la date et de gérer les invités depuis un autre téléphone ou ordinateur.
            </p>
            <div className="share-box">
              <code>{adminLink}</code>
              <CopyButton text={adminLink} />
            </div>
          </details>
        )}
        {isAdmin && organizerSelf && (
          <Link className="btn secondary" href={`/e/${id}/repondre?pour=${organizerSelf.id}`}>
            ✍️ Commencez par donner vos propres disponibilités
          </Link>
        )}
      </div>

      <div className="card highlight stack">
        <span className="badge" style={{ alignSelf: "flex-start" }}>
          Meilleur compromis
        </span>
        <p style={{ fontWeight: 700, fontSize: "1.05rem" }}>{result.headline}</p>
        {responded.length === 0 ? (
          <p className="muted">Les propositions apparaîtront dès les premières réponses.</p>
        ) : best ? (
          <>
            <div className="best-date">{capitalize(formatRange(best.dates))}</div>
            <Meter value={best.attendance} />
            <PeopleChips c={best} />
            {best.perks.length > 0 && <p className="small muted">✨ {best.perks.join(" · ")}</p>}
            <div className="row">
              {isAdmin && !event.chosenStartDate && (
                <button type="button" onClick={() => choose(best.startDate)}>
                  ✅ Valider cette date
                </button>
              )}
              <a className="btn secondary small" href={googleCalendarLink(s, best.startDate, details)} target="_blank" rel="noreferrer">
                + Google Agenda
              </a>
              {platform.icsHref(id, best.startDate) && (
                <a className="btn ghost small" href={platform.icsHref(id, best.startDate)!}>
                  .ics
                </a>
              )}
            </div>
          </>
        ) : null}
        {pendingNames.length > 0 && (
          <p className="small muted">⏳ En attente de : {listFr(pendingNames)}. Leurs réponses peuvent changer le résultat.</p>
        )}
      </div>

      {responded.length > 0 && result.alternatives.length > 0 && (
        <div className="card">
          <h2>Autres bonnes options</h2>
          {result.alternatives.map((c) => (
            <div key={c.startDate} className="option">
              <div className="option-head">
                <strong>{capitalize(formatRange(c.dates))}</strong>
                <span className="small muted">{Math.round(c.attendance * 100)} % de présence</span>
              </div>
              <Meter value={c.attendance} />
              <span className="small muted">{describeCandidate(c)}</span>
              {isAdmin && !event.chosenStartDate && (
                <div>
                  <button type="button" className="small secondary" onClick={() => choose(c.startDate)}>
                    Choisir celle-ci
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {result.planB && (
        <div className="card planb stack">
          <h2>🛟 Plans B (aucune date ne convient à tout le monde)</h2>

          {result.planB.unlocks.length > 0 && (
            <div className="stack">
              <h3>Il suffirait qu&apos;une seule personne se libère</h3>
              {result.planB.unlocks.map((u) => (
                <div key={u.blockerId} className="row" style={{ justifyContent: "space-between" }}>
                  <span>
                    <strong>{capitalize(formatRange(u.candidate.dates))}</strong> : il ne manque
                    que <strong>{u.blockerName}</strong>.
                  </span>
                  <a
                    className="btn small whatsapp"
                    href={whatsappLink(
                      `Coucou ${u.blockerName} ! Pour « ${s.title} », ${formatRange(u.candidate.dates)} est la date où tout le monde serait là… sauf toi 🥲 Tu pourrais te libérer ? ${resultsLink}`,
                    )}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Demander à {u.blockerName}
                  </a>
                </div>
              ))}
            </div>
          )}

          {result.planB.split && (
            <div className="stack">
              <h3>Le faire en deux fois pour voir tout le monde</h3>
              <p>
                <strong>{capitalize(formatRange(result.planB.split.first.dates))}</strong> avec{" "}
                {listFr([...result.planB.split.both, ...result.planB.split.onlyFirst])}
                <br />
                <strong>{capitalize(formatRange(result.planB.split.second.dates))}</strong> avec{" "}
                {listFr([...result.planB.split.both, ...result.planB.split.onlySecond])}
              </p>
              {result.planB.split.missing.length > 0 && (
                <p className="small muted">Toujours absent·e·s : {listFr(result.planB.split.missing)}</p>
              )}
            </div>
          )}

          {result.planB.mostPeople && (
            <p>
              👥 La date qui réunit le plus de monde : <strong>{formatRange(result.planB.mostPeople.dates)}</strong> (
              {result.planB.mostPeople.counts.free + result.planB.mostPeople.counts.partial} personnes, mais il manque quelqu&apos;un
              d&apos;important).
            </p>
          )}

          {result.planB.allIndispensables && (
            <p>
              ⭐ Avec tous les indispensables : <strong>{formatRange(result.planB.allIndispensables.dates)}</strong> —{" "}
              {describeCandidate(result.planB.allIndispensables)}
            </p>
          )}

          {result.planB.widenWindow && (
            <p className="small muted">
              💡 La période est très chargée. Essayez de l&apos;élargir (par ex. au week-end suivant les fêtes)
              {isAdmin ? " en créant un nouvel événement." : "."}
            </p>
          )}
        </div>
      )}

      {participants.length > 0 && (
        <div className="card stack">
          <h2>📅 Vue d&apos;ensemble</h2>
          <div className="legend">
            <span><i style={{ background: "#bbf7d0" }} />libre</span>
            <span><i style={{ background: "#fde68a" }} />avec contrainte / si besoin</span>
            <span><i style={{ background: "#fecdd3" }} />pas dispo</span>
            <span><i style={{ background: "#f1f0f4" }} />pas encore répondu</span>
          </div>
          <div className="heatmap">
            <table>
              <thead>
                <tr>
                  <th />
                  {days.map((d) => (
                    <th key={d} title={formatDayShort(d)}>
                      <div>{WEEKDAY_LABELS[weekday(d)].slice(0, 1).toUpperCase()}</div>
                      <div>{Number(d.slice(8))}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...responded, ...pendingPeople].map((p) => (
                  <tr key={p.id}>
                    <th className="name" title={p.name}>
                      {p.importance === "indispensable" ? "⭐ " : ""}
                      {p.name}
                    </th>
                    {days.map((d) => {
                      const excluded = s.excludedDates.includes(d);
                      const st = p.responded ? p.days[d]?.status ?? "free" : "pending";
                      const isBest = best?.dates.includes(d) && responded.length > 0;
                      return (
                        <td
                          key={d}
                          className={`${excluded ? "excluded" : st} ${isBest ? "best" : ""}`}
                          title={`${p.name} · ${formatDayShort(d)}`}
                        >
                          {p.marks[d] === "ideal" ? "★" : ""}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card stack">
        <h2>👨‍👩‍👧‍👦 Participants ({participants.length})</h2>
        <div className="people-list">
          {participants.map((p) => (
            <div key={p.id} className="person-row">
              <div className="stack" style={{ gap: 2 }}>
                <strong>
                  {p.name} <span className="badge">{IMPORTANCE_LABEL[p.importance]}</span>
                </strong>
                <span className="small muted">
                  {p.responded
                    ? [
                        ...p.sources.map((src) => `📅 ${src.label}`),
                        Object.keys(p.marks).length ? `✍️ ${Object.keys(p.marks).length} jour(s) précisé(s)` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "✓ disponible tout le temps"
                    : "⏳ pas encore répondu"}
                </span>
              </div>
              {isAdmin && (
                <div className="row">
                  <Link className="btn small secondary" href={`/e/${id}/repondre?pour=${p.id}`}>
                    {p.responded ? "Modifier" : "Remplir pour elle/lui"}
                  </Link>
                  <button type="button" className="small ghost" onClick={() => removePerson(p)}>
                    Retirer
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
        {isAdmin && (
          <form onSubmit={addPerson} className="row" style={{ flexWrap: "nowrap" }}>
            <input type="text" placeholder="Ajouter quelqu'un (ex. Mamie)" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={40} />
            <select style={{ width: 160 }} value={newImportance} onChange={(e) => setNewImportance(e.target.value as Importance)}>
              <option value="indispensable">Indispensable</option>
              <option value="important">Important</option>
              <option value="bonus">Si possible</option>
            </select>
            <button type="submit" className="small">
              Ajouter
            </button>
          </form>
        )}
        <Link className="btn ghost" href={`/e/${id}/repondre`}>
          Je veux répondre / modifier ma réponse
        </Link>
      </div>

      {best && responded.length > 0 && (
        <p className="small muted" style={{ textAlign: "center" }}>
          {capitalize(formatRange(best.dates))} · score {best.score} · {result.perfectCount} date(s) parfaite(s) sur la période
        </p>
      )}
    </main>
  );
}
