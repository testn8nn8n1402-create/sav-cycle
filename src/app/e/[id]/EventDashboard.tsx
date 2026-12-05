"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Avatar, AvatarStack } from "@/components/Avatar";
import { CopyButton } from "@/components/CopyButton";
import { DateTile } from "@/components/DateTile";
import { api, rememberRecent, takeAdminToken, whatsappLink } from "@/lib/client";
import { platform } from "@/lib/platform";
import { googleCalendarLink } from "@/lib/calendar/export";
import { addDays, eachDay, formatDayLong, formatDayShort, formatRange, weekday, WEEKDAY_LABELS } from "@/lib/dates";
import { capitalize, listFr } from "@/lib/scheduler/engine";
import type { EventView, PublicParticipant } from "@/lib/planner/types";
import { SLOT_PRESETS, type Candidate, type Importance } from "@/lib/scheduler/types";

const IMPORTANCE_LABEL: Record<Importance, string> = {
  indispensable: "⭐ indispensable",
  important: "",
  bonus: "si possible",
};

function slotLabel(view: EventView): string {
  const s = view.event.settings.slot;
  if (s.kind === "custom") return `de ${s.start} à ${s.end}`;
  return SLOT_PRESETS[s.kind].label.toLowerCase();
}

const VERDICT_LABEL = { free: "✓ vient", partial: "peut-être", busy: "✕ ne peut pas" } as const;

function PeopleList({ c }: { c: Candidate }) {
  return (
    <ul className="people-verdicts">
      {c.verdicts.map((v) => (
        <li key={v.participantId}>
          <Avatar name={v.name} />
          <span>{v.name}</span>
          <span className={`verdict ${v.status}`}>{VERDICT_LABEL[v.status]}</span>
        </li>
      ))}
    </ul>
  );
}

function missingText(c: Candidate): string {
  const busy = c.verdicts.filter((v) => v.status === "busy").map((v) => v.name);
  const maybe = c.verdicts.filter((v) => v.status === "partial").map((v) => v.name);
  const parts: string[] = [];
  if (busy.length) parts.push(`sans ${listFr(busy)}`);
  if (maybe.length) parts.push(`${listFr(maybe)} : peut-être`);
  return parts.length ? parts.join(" · ") : "tout le monde peut venir";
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
      .then((v) => {
        setView(v);
        rememberRecent("event", id, v.event.settings.title);
      })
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
  const inviteText = `${s.title} 🎉\n${event.description ? event.description + "\n" : ""}Quels jours pouvez-vous venir ? Touchez le lien et répondez Oui ou Non pour chaque jour (1 minute, sans inscription) : ${respondLink}`;
  const resultsLink = `${origin}/e/${id}`;
  const details = `${event.description ? event.description + "\n\n" : ""}${resultsLink}`;
  const best = result.best;
  const days = eachDay(s.windowStart, s.windowEnd);
  const responded = participants.filter((p) => p.responded);
  const pendingPeople = participants.filter((p) => !p.responded);
  const organizerSelf = participants.find((p) => !p.responded && p.name === event.organizerName);
  const showInviteFirst = isAdmin && (isNew || responded.length <= 1);
  const comingCount = best ? best.verdicts.filter((v) => v.status !== "busy").length : 0;
  const chosen = event.chosenStartDate;

  const shareCard = (
    <div className={`card stack ${showInviteFirst ? "highlight" : ""}`}>
      {isNew && <p className="success">C&apos;est créé ! 👍</p>}
      <h2>{showInviteFirst ? "Maintenant, envoyez le lien à la famille" : "Inviter la famille"}</h2>
      <p className="muted">Chacun touche le lien et répond Oui ou Non pour chaque jour. Pas besoin de compte.</p>
      <a className="btn big whatsapp" href={whatsappLink(inviteText)} target="_blank" rel="noreferrer">
        💬 Envoyer sur WhatsApp
      </a>
      <div className="share-box">
        <code>{respondLink.replace(/^https?:\/\//, "")}</code>
        <CopyButton text={respondLink} label="Copier" />
      </div>
      {isAdmin && organizerSelf && (
        <Link className="btn secondary" href={`/e/${id}/repondre?pour=${organizerSelf.id}`}>
          ✏️ Donner d&apos;abord mes propres réponses
        </Link>
      )}
    </div>
  );

  const decidedDays = chosen ? Array.from({ length: s.durationDays }, (_, i) => addDays(chosen, i)) : [];

  return (
    <main className="container narrow">
      <section className="hero simple">
        <p className="kicker">
          <Avatar name={event.organizerName} size="sm" />
          Organisé par {event.organizerName}
        </p>
        <h1>{s.title}</h1>
        <div className="meta-chips">
          <span>
            🗓️ Du {formatDayShort(s.windowStart)} au {formatDayShort(s.windowEnd)}
          </span>
          {s.slot.kind !== "journee" && <span>🕐 {capitalize(slotLabel(view))}</span>}
          {s.durationDays > 1 && <span>⏳ {s.durationDays} jours</span>}
        </div>
        {event.description && <p style={{ marginTop: 12 }}>{event.description}</p>}
      </section>

      {error && <p className="error">{error}</p>}

      {showInviteFirst && shareCard}

      {chosen ? (
        <div className="card decided stack">
          <p className="kicker">✅ C&apos;est décidé !</p>
          <div className="best-row">
            <DateTile day={chosen} big />
            <div className="best-date">{capitalize(formatRange(decidedDays))}</div>
          </div>
          <div className="stack" style={{ gap: 10 }}>
            <a className="btn big light" href={googleCalendarLink(s, chosen, details)} target="_blank" rel="noreferrer">
              Ajouter à mon agenda Google
            </a>
            {platform.icsHref(id, chosen) && (
              <a className="btn big light" href={platform.icsHref(id, chosen)!}>
                Ajouter à mon agenda iPhone / Outlook
              </a>
            )}
            <a
              className="btn big whatsapp"
              href={whatsappLink(`📅 C'est décidé : ${s.title} le ${formatRange([chosen])} ! ${resultsLink}`)}
              target="_blank"
              rel="noreferrer"
            >
              💬 Annoncer la date sur WhatsApp
            </a>
            {isAdmin && (
              <button type="button" className="ghost light" onClick={() => choose(null)}>
                Changer de date
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="card answer-card stack">
          <p className="kicker">🏆 Le meilleur jour</p>
          {responded.length === 0 || !best ? (
            <div className="empty-note">
              <span className="emoji" aria-hidden>
                ⏳
              </span>
              <span>Personne n&apos;a encore répondu. Dès les premières réponses, le meilleur jour s&apos;affichera ici.</span>
            </div>
          ) : (
            <>
              <div className="best-row">
                <DateTile day={best.startDate} big />
                <div>
                  <div className="best-date">{capitalize(formatRange(best.dates))}</div>
                  <p className="big-note">
                    {comingCount === best.verdicts.length
                      ? `🎉 Tout le monde peut venir !`
                      : `${comingCount} personnes sur ${best.verdicts.length} peuvent venir`}
                  </p>
                </div>
              </div>
              <PeopleList c={best} />
              {isAdmin && (
                <button type="button" className="big" onClick={() => choose(best.startDate)}>
                  ✅ Choisir ce jour
                </button>
              )}
            </>
          )}
          {pendingPeople.length > 0 && (
            <div className="waiting">
              <div className="waiting-who">
                <AvatarStack names={pendingPeople.map((p) => p.name)} max={4} />
                <p>
                  <strong>Pas encore répondu :</strong> {listFr(pendingPeople.map((p) => p.name))}
                </p>
              </div>
              <a
                className="btn whatsapp"
                href={whatsappLink(`Coucou ! Il ne manque plus que ta réponse pour « ${s.title} » 🙂 Ça prend une minute : ${respondLink}`)}
                target="_blank"
                rel="noreferrer"
              >
                💬 Leur rappeler de répondre
              </a>
            </div>
          )}
        </div>
      )}

      {!chosen && responded.length > 0 && result.alternatives.length > 0 && (
        <div className="card stack">
          <h2>Les autres jours possibles</h2>
          <div className="alt-list">
            {result.alternatives.map((c) => (
              <div key={c.startDate} className={`alt-row ${isAdmin ? "" : "no-action"}`}>
                <DateTile day={c.startDate} />
                <div className="alt-text">
                  <strong>{capitalize(formatRange(c.dates))}</strong>
                  <span className="muted small">{missingText(c)}</span>
                </div>
                {isAdmin && (
                  <button type="button" className="small secondary" onClick={() => choose(c.startDate)}>
                    Choisir
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {!chosen && result.planB && responded.length > 0 && (
        <div className="card planb stack">
          <h2>💡 Aucun jour ne va à tout le monde</h2>
          <p className="muted">Quelques idées pour réunir tout le monde quand même :</p>
          <div>
            {result.planB.unlocks.map((u) => (
              <div key={u.blockerId} className="planb-row">
                <p>
                  Le <strong>{formatRange(u.candidate.dates)}</strong>, tout le monde peut venir sauf <strong>{u.blockerName}</strong>.
                </p>
                <a
                  className="btn small whatsapp"
                  href={whatsappLink(
                    `Coucou ${u.blockerName} ! Pour « ${s.title} », le ${formatRange(u.candidate.dates)} tout le monde serait là… sauf toi 🥲 Tu pourrais te libérer ? ${resultsLink}`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                >
                  💬 Demander à {u.blockerName}
                </a>
              </div>
            ))}
            {result.planB.split && (
              <div className="planb-row">
                <p>
                  👥 <strong>Faire la fête en deux fois :</strong> le {formatRange(result.planB.split.first.dates)} avec{" "}
                  {listFr([...result.planB.split.both, ...result.planB.split.onlyFirst])}, puis le{" "}
                  {formatRange(result.planB.split.second.dates)} avec {listFr([...result.planB.split.both, ...result.planB.split.onlySecond])}.
                  {result.planB.split.missing.length > 0 && ` (Toujours absents : ${listFr(result.planB.split.missing)}.)`}
                </p>
              </div>
            )}
            {result.planB.widenWindow && (
              <div className="planb-row">
                <p className="muted">Tout le monde est très pris sur cette période. Vous pouvez essayer d&apos;autres dates.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {!showInviteFirst && shareCard}

      <div className="card stack">
        <div className="section-head">
          <h2>Les invités</h2>
          <span className="count">{participants.length}</span>
        </div>
        <div className="people-list">
          {participants.map((p) => (
            <div key={p.id} className="person-row">
              <Avatar name={p.name} />
              <div className="person-info">
                <strong>
                  {p.name}
                  {IMPORTANCE_LABEL[p.importance] && <span className="badge">{IMPORTANCE_LABEL[p.importance]}</span>}
                </strong>
                <span className="small muted">{p.responded ? "✓ a répondu" : "⏳ pas encore répondu"}</span>
              </div>
              {isAdmin ? (
                <div className="person-actions">
                  <Link className="btn small secondary" href={`/e/${id}/repondre?pour=${p.id}`} aria-label={`Répondre pour ${p.name}`}>
                    {p.responded ? "Modifier" : "Remplir"}
                  </Link>
                  <button type="button" className="small ghost icon" onClick={() => removePerson(p)} aria-label={`Retirer ${p.name}`} title="Retirer">
                    ✕
                  </button>
                </div>
              ) : (
                <span />
              )}
            </div>
          ))}
        </div>
        {isAdmin && (
          <form onSubmit={addPerson} className="add-person">
            <input type="text" placeholder="Prénom à ajouter" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={40} />
            <button
              type="button"
              className={`star ${newImportance === "indispensable" ? "on" : ""}`}
              aria-pressed={newImportance === "indispensable"}
              aria-label="Doit absolument venir"
              title="Doit absolument venir"
              onClick={() => setNewImportance((v) => (v === "indispensable" ? "important" : "indispensable"))}
            >
              {newImportance === "indispensable" ? "⭐" : "☆"}
            </button>
            <button type="submit" disabled={!newName.trim()}>
              Ajouter
            </button>
          </form>
        )}
        <Link className="btn secondary" href={`/e/${id}/repondre`}>
          ✏️ Répondre ou modifier
        </Link>
      </div>

      {participants.length > 0 && (
        <details className="card more">
          <summary>📊 Voir le détail jour par jour</summary>
          <div className="stack" style={{ marginTop: 12 }}>
            <div className="legend">
              <span>
                <i style={{ background: "#bfe6cc" }} />
                peut venir
              </span>
              <span>
                <i style={{ background: "#fbdc8e" }} />
                peut-être
              </span>
              <span>
                <i style={{ background: "#f6b9b6" }} />
                ne peut pas
              </span>
              <span>
                <i style={{ background: "#f1ebe4" }} />
                pas répondu
              </span>
            </div>
            <div className="heatmap">
              <table>
                <thead>
                  <tr>
                    <th className="name" />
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
                        const isBest = (chosen ? d === chosen : best?.dates.includes(d)) && responded.length > 0;
                        return (
                          <td key={d} className={`${excluded ? "excluded" : st} ${isBest ? "best" : ""}`} title={`${p.name} · ${formatDayShort(d)}`}>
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
        </details>
      )}

      {isAdmin && (
        <details className="card more">
          <summary>🔑 Mon lien d&apos;organisateur</summary>
          <div className="stack" style={{ marginTop: 12 }}>
            <p className="small muted">
              Il permet de choisir le jour et de gérer les invités depuis un autre téléphone. Gardez-le pour vous, ne l&apos;envoyez
              pas à la famille.
            </p>
            <div className="share-box">
              <code>{adminLink.replace(/^https?:\/\//, "")}</code>
              <CopyButton text={adminLink} />
            </div>
          </div>
        </details>
      )}
    </main>
  );
}
