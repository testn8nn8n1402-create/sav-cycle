"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Avatar, AvatarStack } from "@/components/Avatar";
import { CopyButton } from "@/components/CopyButton";
import { Icon } from "@/components/Icon";
import { MonthCalendar } from "@/components/MonthCalendar";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { googleCalendarLink } from "@/lib/calendar/export";
import { api, rememberRecent, takeAdminToken } from "@/lib/client";
import { addDays, eachDay, formatDayShort, formatRange, formatWindow, weekday, WEEKDAY_LABELS } from "@/lib/dates";
import { askToFreeUpMessage, decidedMessage, inviteMessage, reminderMessage } from "@/lib/messages";
import { platform } from "@/lib/platform";
import { capitalize, listFr } from "@/lib/scheduler/engine";
import type { EventView, PublicParticipant } from "@/lib/planner/types";
import { SLOT_PRESETS, type Candidate, type Importance } from "@/lib/scheduler/types";

const VERDICT_LABEL = { free: "peut venir", partial: "peut-être", busy: "ne peut pas" } as const;

function slotLabel(view: EventView): string | null {
  const s = view.event.settings.slot;
  if (s.kind === "journee") return null;
  if (s.kind === "custom") return `de ${s.start} à ${s.end}`;
  return SLOT_PRESETS[s.kind].label.toLowerCase();
}

function comingCount(c: Candidate): number {
  return c.verdicts.filter((v) => v.status !== "busy").length;
}

function missingText(c: Candidate): string {
  const busy = c.verdicts.filter((v) => v.status === "busy").map((v) => v.name);
  const maybe = c.verdicts.filter((v) => v.status === "partial").map((v) => v.name);
  const parts: string[] = [];
  if (busy.length) parts.push(`sans ${listFr(busy)}`);
  if (maybe.length) parts.push(`${listFr(maybe)} peut-être`);
  return parts.length ? capitalize(parts.join(", ")) : "Tout le monde peut venir";
}

export function EventDashboard({ id }: { id: string }) {
  const [view, setView] = useState<EventView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [isNew, setIsNew] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newImportance, setNewImportance] = useState<Importance>("important");

  const headers = useCallback((): Record<string, string> => (adminToken ? { "x-admin-token": adminToken } : {}), [adminToken]);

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
      setPicked(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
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
  const info = { title: s.title, organizerName: event.organizerName, windowStart: s.windowStart, windowEnd: s.windowEnd };
  const respondLink = `${origin}/e/${id}/repondre`;
  const resultsLink = `${origin}/e/${id}`;
  const adminLink = adminToken ? `${origin}/e/${id}?admin=${adminToken}` : "";
  const details = `${event.description ? event.description + "\n\n" : ""}${resultsLink}`;
  const best = result.best;
  const responded = participants.filter((p) => p.responded);
  const pendingPeople = participants.filter((p) => !p.responded);
  const organizerSelf = participants.find((p) => !p.responded && p.name === event.organizerName);
  const showInviteFirst = isAdmin && (isNew || responded.length <= 1);
  const chosen = event.chosenStartDate;
  const decidedDays = chosen ? Array.from({ length: s.durationDays }, (_, i) => addDays(chosen, i)) : [];
  const byDay = new Map(result.ranked.map((c) => [c.startDate, c]));
  const current = (picked && byDay.get(picked)) || best;
  const total = responded.length;
  const when = [capitalize(formatWindow(s.windowStart, s.windowEnd)), slotLabel(view), s.durationDays > 1 ? `${s.durationDays} jours` : null]
    .filter(Boolean)
    .join(", ");

  const invite = (
    <section className={showInviteFirst ? "card highlight stack" : "section stack"}>
      {isNew && <p className="success">C&apos;est créé.</p>}
      <h2>{showInviteFirst ? "Envoyez le lien à la famille" : "Inviter la famille"}</h2>
      <p className="muted" style={{ margin: 0 }}>
        Chacun coche ses jours libres sur son téléphone. Pas de compte, rien à installer.
      </p>
      <WhatsAppButton text={inviteMessage(info, respondLink)} className="btn big whatsapp">
        Envoyer sur WhatsApp
      </WhatsAppButton>
      <div className="share-box">
        <code>{respondLink.replace(/^https?:\/\//, "")}</code>
        <CopyButton text={respondLink} label="Copier" />
      </div>
      {isAdmin && organizerSelf && (
        <Link className="btn secondary" href={`/e/${id}/repondre?pour=${organizerSelf.id}`}>
          Cocher d&apos;abord mes jours
        </Link>
      )}
    </section>
  );

  return (
    <main className="container narrow">
      <section className="hero simple" style={{ paddingBottom: 16 }}>
        <h1>{s.title}</h1>
        <div className="byline">
          <Avatar name={event.organizerName} size="sm" />
          <span>
            {event.organizerName}, {when.charAt(0).toLowerCase() + when.slice(1)}
          </span>
        </div>
        {event.description && <p>{event.description}</p>}
      </section>

      {error && <p className="error">{error}</p>}

      {showInviteFirst && invite}

      {chosen ? (
        <section className="day-panel decided-panel" style={{ marginTop: 0 }}>
          <p className="label">C&apos;est décidé</p>
          <h2>{capitalize(formatRange(decidedDays))}</h2>
          {byDay.get(chosen) && total > 0 && (
            <p className="tally">
              {comingCount(byDay.get(chosen)!)} personne{comingCount(byDay.get(chosen)!) > 1 ? "s" : ""} sur {byDay.get(chosen)!.verdicts.length} peuvent
              venir.
            </p>
          )}
          <div className="actions">
            <a className="btn light" href={googleCalendarLink(s, chosen, details)} target="_blank" rel="noreferrer">
              Ajouter à Google Agenda
            </a>
            {platform.icsHref(id, chosen) && (
              <a className="btn light" href={platform.icsHref(id, chosen)!}>
                Ajouter à l&apos;agenda iPhone ou Outlook
              </a>
            )}
            <WhatsAppButton text={decidedMessage(info, decidedDays, resultsLink)}>Annoncer la date sur WhatsApp</WhatsAppButton>
            {isAdmin && (
              <button type="button" className="ghost" style={{ color: "#fff" }} onClick={() => choose(null)}>
                Changer de date
              </button>
            )}
          </div>
        </section>
      ) : (
        <section className="section">
          {total === 0 ? (
            <p className="muted" style={{ marginBottom: 14 }}>
              Personne n&apos;a encore répondu. Dès les premières réponses, le calendrier se colore et le meilleur jour est entouré.
            </p>
          ) : null}
          <MonthCalendar
            start={s.windowStart}
            end={s.windowEnd}
            day={(d) => {
              const c = byDay.get(d);
              if (!c || total === 0) return {};
              return {
                // Le vert suit le classement : un jour où manque une personne indispensable reste pâle.
                heat: c.missingIndispensable.length > 0 ? Math.min(0.3, c.attendance) : c.attendance,
                label: `${c.counts.free + c.counts.partial}/${total}`,
                circled: d === best?.startDate,
                current: picked === d,
              };
            }}
            onPick={total > 0 ? (d) => byDay.has(d) && setPicked(d === picked ? null : d) : undefined}
            pickLabel={(d, st) => `${capitalize(formatRange([d]))}${st.label ? `, ${st.label.replace("/", " sur ")} peuvent venir` : ""}`}
          />
          {total > 0 && (
            <div className="cal-legend">
              <span>
                <i style={{ background: "var(--green)" }} />
                Plus c&apos;est vert, mieux c&apos;est
              </span>
              <span>
                <i className="ring" />
                Le meilleur jour
              </span>
            </div>
          )}

          {current && total > 0 && (
            <div className="day-panel">
              <p className="label">{current === best ? "Le meilleur jour" : "Le jour touché"}</p>
              <h2>{capitalize(formatRange(current.dates))}</h2>
              <p className="tally">
                {comingCount(current) === current.verdicts.length
                  ? "Tout le monde peut venir."
                  : `${comingCount(current)} personne${comingCount(current) > 1 ? "s" : ""} sur ${current.verdicts.length} peuvent venir.`}
                {current.missingIndispensable.length > 0 &&
                  ` Sans ${listFr(current.missingIndispensable)}, qui ${current.missingIndispensable.length > 1 ? "doivent" : "doit"} absolument venir.`}
              </p>
              <ul className="people-verdicts">
                {current.verdicts.map((v) => (
                  <li key={v.participantId}>
                    <Avatar name={v.name} size="sm" />
                    <span>{v.name}</span>
                    <span className={`verdict ${v.status}`}>{VERDICT_LABEL[v.status]}</span>
                  </li>
                ))}
              </ul>
              {isAdmin && (
                <div className="actions">
                  <button type="button" onClick={() => choose(current.startDate)}>
                    Choisir ce jour
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {pendingPeople.length > 0 && !chosen && (
        <div className="waiting" style={{ marginBottom: 32 }}>
          <div className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
            <AvatarStack names={pendingPeople.map((p) => p.name)} max={4} />
            <p>
              <strong>Pas encore répondu</strong>
              <br />
              {listFr(pendingPeople.map((p) => p.name))}
            </p>
          </div>
          <WhatsAppButton text={reminderMessage(info, respondLink)}>Leur rappeler sur WhatsApp</WhatsAppButton>
        </div>
      )}

      {!chosen && total > 0 && result.alternatives.length > 0 && (
        <section className="section">
          <h2 style={{ marginBottom: 10 }}>Les autres bons jours</h2>
          <div className="alt-list">
            {result.alternatives.slice(0, 4).map((c) => (
              <button
                key={c.startDate}
                type="button"
                className="alt-row"
                onClick={() => {
                  setPicked(c.startDate);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                <span className="alt-text">
                  <strong>{capitalize(formatRange(c.dates))}</strong>
                  <span>{missingText(c)}</span>
                </span>
                <span className="alt-score">
                  {comingCount(c)}/{c.verdicts.length}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!chosen && result.planB && total > 0 && (
        <section className="section">
          <h2 style={{ marginBottom: 4 }}>Aucun jour ne va à tout le monde</h2>
          <p className="muted">Quelques idées pour réunir tout le monde quand même.</p>
          <div style={{ borderTop: "1px solid var(--line)" }}>
            {result.planB.unlocks.map((u) => (
              <div key={u.blockerId} className="planb-row">
                <p>
                  Le <strong>{formatRange(u.candidate.dates)}</strong>, tout le monde peut venir sauf <strong>{u.blockerName}</strong>.
                </p>
                {u.blockerName !== event.organizerName && (
                  <WhatsAppButton text={askToFreeUpMessage(info, u.blockerName, u.candidate.dates, resultsLink)} className="btn small whatsapp">
                    Demander à {u.blockerName}
                  </WhatsAppButton>
                )}
              </div>
            ))}
            {result.planB.split && (
              <div className="planb-row">
                <p>
                  <strong>Se voir en deux fois :</strong> le {formatRange(result.planB.split.first.dates)} avec{" "}
                  {listFr([...result.planB.split.both, ...result.planB.split.onlyFirst])}, puis le {formatRange(result.planB.split.second.dates)} avec{" "}
                  {listFr([...result.planB.split.both, ...result.planB.split.onlySecond])}.
                  {result.planB.split.missing.length > 0 && ` Toujours absents : ${listFr(result.planB.split.missing)}.`}
                </p>
              </div>
            )}
            {result.planB.widenWindow && (
              <div className="planb-row">
                <p className="muted">Tout le monde est très pris sur cette période. Essayez d&apos;autres dates.</p>
              </div>
            )}
          </div>
        </section>
      )}

      {!showInviteFirst && invite}

      <section className="section">
        <div className="section-head">
          <h2>Les invités</h2>
          <span className="count">
            {total} sur {participants.length} ont répondu
          </span>
        </div>
        <div className="people-list">
          {participants.map((p) => (
            <div key={p.id} className="person-row">
              <Avatar name={p.name} />
              <div className="person-info">
                <strong>
                  {p.name}
                  {p.importance === "indispensable" && <span className="badge">indispensable</span>}
                </strong>
                <span className="hint">{p.responded ? "a répondu" : "pas encore répondu"}</span>
              </div>
              {isAdmin ? (
                <div className="person-actions">
                  <Link className="btn small secondary" href={`/e/${id}/repondre?pour=${p.id}`} aria-label={`Cocher les jours de ${p.name}`}>
                    {p.responded ? "Modifier" : "Cocher"}
                  </Link>
                  <button type="button" className="icon-btn" onClick={() => removePerson(p)} aria-label={`Retirer ${p.name}`} title="Retirer">
                    <Icon name="x" size={18} />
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
            <input type="text" aria-label="Prénom à ajouter" placeholder="Prénom à ajouter" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={40} />
            <button
              type="button"
              className={`star ${newImportance === "indispensable" ? "on" : ""}`}
              aria-pressed={newImportance === "indispensable"}
              aria-label="Doit absolument venir"
              title="Doit absolument venir"
              onClick={() => setNewImportance((v) => (v === "indispensable" ? "important" : "indispensable"))}
            >
              <Icon name="star" />
            </button>
            <button type="submit" disabled={!newName.trim()}>
              Ajouter
            </button>
          </form>
        )}
        <Link className="btn secondary big" style={{ marginTop: 16 }} href={`/e/${id}/repondre`}>
          Cocher ou modifier mes jours
        </Link>
      </section>

      {total > 0 && (
        <details className="card more">
          <summary>Le tableau complet, personne par personne</summary>
          <div className="stack" style={{ marginTop: 8 }}>
            <div className="legend">
              <span>
                <i style={{ background: "#9fd3b3" }} />
                libre
              </span>
              <span>
                <i style={{ background: "#f7d49a" }} />
                peut-être
              </span>
              <span>
                <i style={{ background: "#f3b1ae" }} />
                pas libre
              </span>
              <span>
                <i style={{ background: "var(--paper)" }} />
                pas répondu
              </span>
            </div>
            <div className="heatmap">
              <table>
                <thead>
                  <tr>
                    <th className="name" />
                    {eachDay(s.windowStart, s.windowEnd).map((d) => (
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
                        {p.name}
                      </th>
                      {eachDay(s.windowStart, s.windowEnd).map((d) => {
                        const excluded = s.excludedDates.includes(d);
                        const st = p.responded ? (p.days[d]?.status ?? "free") : "pending";
                        const isBest = chosen ? decidedDays.includes(d) : best?.dates.includes(d);
                        return <td key={d} className={`${excluded ? "excluded" : st} ${isBest ? "best" : ""}`} title={`${p.name}, ${formatDayShort(d)}`} />;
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
          <summary>Mon lien d&apos;organisateur</summary>
          <div className="stack" style={{ marginTop: 8 }}>
            <p className="small muted" style={{ margin: 0 }}>
              Pour choisir le jour et gérer les invités depuis un autre téléphone. Gardez-le pour vous.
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
