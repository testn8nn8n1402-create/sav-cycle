"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CopyButton } from "@/components/CopyButton";
import { Icon } from "@/components/Icon";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { KitPanel } from "@/components/KitPanel";
import { api, readLocal, rememberRecent, takeAdminToken, writeLocal } from "@/lib/client";
import { multiDayInviteMessage } from "@/lib/messages";
import { platform } from "@/lib/platform";
import { addDays, formatDayShort } from "@/lib/dates";
import { getFormat, type ChallengeFormat } from "@/lib/defis/formats";
import { buildDayKit, buildFinaleKit, buildTeaserKit, fill } from "@/lib/defis/kit";
import type { AgendaDay, ChallengeView, PublicEntry } from "@/lib/defis/types";

/** Roue filmable : défile au moins 2,6 s puis s'arrête sur le nom tiré par le serveur. */
function Wheel({ names, target, onDone }: { names: string[]; target: string | null; onDone: () => void }) {
  const [current, setCurrent] = useState(names[0] ?? "…");
  const [landed, setLanded] = useState(false);
  const targetRef = useRef(target);
  targetRef.current = target;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const namesRef = useRef(names);
  namesRef.current = names;

  useEffect(() => {
    let i = 0;
    let delay = 60;
    let timer: ReturnType<typeof setTimeout>;
    const started = Date.now();
    const tick = () => {
      if (Date.now() - started >= 2600 && targetRef.current) {
        setCurrent(targetRef.current);
        setLanded(true);
        timer = setTimeout(() => doneRef.current(), 1200);
        return;
      }
      const list = namesRef.current;
      i = (i + 1) % list.length;
      setCurrent(list[i]);
      delay = Math.min(260, delay * 1.08);
      timer = setTimeout(tick, delay);
    };
    timer = setTimeout(tick, delay);
    return () => clearTimeout(timer);
  }, []);

  return <div className="wheel">{landed ? "Tiré au sort : " : ""}{current}</div>;
}

const FILMING_KEY = "tribu:filmer";

export function ChallengeDashboard({ id }: { id: string }) {
  const [view, setView] = useState<ChallengeView | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [isNew, setIsNew] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openKit, setOpenKit] = useState<string | null>(null);
  const [filming, setFilming] = useState(false);
  const [spinning, setSpinning] = useState<string | null>(null);
  const [drawn, setDrawn] = useState<{ name: string; view: ChallengeView } | null>(null);

  const headers = useCallback(
    (): Record<string, string> => (adminToken ? { "x-admin-token": adminToken } : {}),
    [adminToken],
  );

  useEffect(() => {
    const token = takeAdminToken("defi", id);
    setAdminToken(token);
    setOrigin(platform.origin());
    setFilming(readLocal<boolean>(FILMING_KEY) === true);
    const params = platform.search();
    if (params.get("nouveau")) {
      setIsNew(true);
      params.delete("nouveau");
      platform.replaceSearch(params);
    }
    api<ChallengeView>(`/api/defis/${id}`, { headers: token ? { "x-admin-token": token } : {} })
      .then((v) => {
        setView(v);
        rememberRecent("defi", id, v.challenge.title);
      })
      .catch((e) => setError((e as Error).message));
  }, [id]);

  async function act(body: Record<string, unknown>) {
    try {
      setError(null);
      setView(await api<ChallengeView>(`/api/defis/${id}`, { method: "PATCH", body, headers: headers() }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function startDraw(day: string) {
    setError(null);
    setDrawn(null);
    setSpinning(day);
    try {
      const next = await api<ChallengeView>(`/api/defis/${id}`, { method: "PATCH", body: { action: "draw", day }, headers: headers() });
      setDrawn({ name: next.agenda.find((d) => d.day === day)?.draw?.from ?? "?", view: next });
    } catch (e) {
      setSpinning(null);
      setError((e as Error).message);
    }
  }

  function finishDraw(day: string) {
    if (drawn) setView(drawn.view);
    setDrawn(null);
    setSpinning(null);
    setOpenKit(`d-${day}`);
  }

  if (!view) {
    return <main className="container narrow">{error ? <p className="error">{error}</p> : <p className="muted">Chargement…</p>}</main>;
  }

  const c = view.challenge;
  const format = getFormat(c.formatId) as ChallengeFormat;
  const total = c.days;
  const base = { creator: c.creatorName, total, n: 1 };
  const participateLink = `${origin}/d/${id}/participer`;
  const adminLink = adminToken ? `${origin}/d/${id}?admin=${adminToken}` : "";
  const invite = multiDayInviteMessage(c.title, fill(format.invite, { ...base, link: "{link}" }), participateLink);
  const isAdmin = view.isAdmin;
  const endDate = addDays(c.startDate, total - 1);
  const allNames = [...new Set(view.agenda.flatMap((d) => d.entries.map((e) => e.from)).concat(view.reserve.map((e) => e.from)))];
  const wheelNames = allNames.length ? allNames : ["…"];
  const highlights = view.agenda
    .flatMap((d) => (d.draw ? [`${d.draw.from} : ${d.draw.mission}`] : d.entries.filter((e) => e.text).map((e) => `${e.from} : ${e.text}`)))
    .slice(0, 5);

  const cardFor = (key: string, label: string, quote: string | null, footer: string | null) => ({
    colors: format.colors,
    emoji: format.emoji,
    kicker: format.name,
    big: label,
    quote,
    footer,
    fileName: `${format.id}-${key}.png`,
  });

  function entryKit(day: AgendaDay, e: PublicEntry) {
    const kit = buildDayKit(format, { ...base, n: day.index, from: e.from, request: e.text });
    const quote = e.hidden ? "Surprise !" : e.text;
    return <KitPanel kit={kit} card={cardFor(`jour-${day.index}`, kit.label, quote, `${format.secret ? "par" : "Demande de"} ${e.from}`)} />;
  }

  function drawKit(day: AgendaDay) {
    if (!day.draw) return null;
    const kit = buildDayKit(format, { ...base, n: day.index, from: day.draw.from, mission: day.draw.mission });
    return <KitPanel kit={kit} card={cardFor(`jour-${day.index}`, kit.label, `Mission : ${day.draw.mission}`, `avec ${day.draw.from}`)} />;
  }

  function moveSelect(e: PublicEntry, current: string | null) {
    return (
      <select
        style={{ width: "auto", padding: "0.3rem 0.5rem", fontSize: "0.85rem" }}
        value={current ?? "reserve"}
        onChange={(ev) => act({ action: "move", entryId: e.id, day: ev.target.value })}
        aria-label="Déplacer"
      >
        {view!.agenda.map((d) => (
          <option key={d.day} value={d.day}>
            Jour {d.index} · {formatDayShort(d.day)}
          </option>
        ))}
        <option value="reserve">En réserve</option>
      </select>
    );
  }

  function renderEntry(e: PublicEntry, day: AgendaDay | null) {
    const key = `e-${e.id}`;
    return (
      <div key={e.id} className={`entry ${e.done ? "done" : ""}`} style={{ flexDirection: "column", alignItems: "stretch" }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="stack" style={{ gap: 2, minWidth: 0, flex: 1 }}>
            <span className="who">
              {e.from}
              {e.done && <span className="badge" style={{ marginLeft: 8 }}>fait</span>}
            </span>
            <span>{e.hidden ? "Surprise cachée jusqu'au jour J" : e.text || <em className="muted">(pas d&apos;idée de mission)</em>}</span>
            {e.practical && <span className="small muted">{e.practical}</span>}
          </div>
          {isAdmin && (
            <div className="row">
              {filming && day && format.mode === "demandes" && (
                <button type="button" className="small" onClick={() => setOpenKit(openKit === key ? null : key)}>
                  Kit vidéo
                </button>
              )}
              {format.mode === "demandes" && moveSelect(e, day?.day ?? null)}
              {format.mode === "demandes" && (
                <button type="button" className="small ghost" onClick={() => act({ action: "done", entryId: e.id, done: !e.done })}>
                  {e.done ? "Annuler" : "Fait"}
                </button>
              )}
              <button
                type="button"
                className="icon-btn"
                aria-label={`Supprimer la participation de ${e.from}`}
                onClick={() => platform.confirm(`Supprimer la participation de ${e.from} ?`) && act({ action: "delete", entryId: e.id })}
              >
                <Icon name="x" size={18} />
              </button>
            </div>
          )}
        </div>
        {filming && isAdmin && day && openKit === key && entryKit(day, e)}
      </div>
    );
  }

  return (
    <main className="container narrow">
      <section className="hero simple">
        <span className="badge" style={{ background: format.colors[0], color: "#fff", marginBottom: 10 }}>
          {format.name}
        </span>
        <h1>{c.title}</h1>
        <p>{fill(format.rule, base)}</p>
        <p className="small muted">
          Du {formatDayShort(c.startDate)} au {formatDayShort(endDate)}, {view.entryCount}{" "}
          {format.mode === "tirage" ? "personne(s) dans la roue" : "participation(s)"}
        </p>
      </section>

      {isAdmin && (
        <label className="film-toggle">
          <input
            type="checkbox"
            checked={filming}
            onChange={(e) => {
              setFilming(e.target.checked);
              writeLocal(FILMING_KEY, e.target.checked);
            }}
          />
          <span>Je veux filmer ce défi (idées de vidéo pour TikTok ou Instagram)</span>
        </label>
      )}

      {error && <p className="error">{error}</p>}

      <section className={isNew ? "card highlight stack" : "section stack"}>
        {isNew && <p className="success">Ton défi est prêt.</p>}
        <h2>Le lien pour participer</h2>
        <p className="muted" style={{ margin: 0 }}>
          Envoie-le à tes proches : chacun choisit son jour, sans compte ni application.
        </p>
        <WhatsAppButton text={invite} className="btn big whatsapp">
          Envoyer sur WhatsApp
        </WhatsAppButton>
        <div className="share-box">
          <code>{participateLink.replace(/^https?:\/\//, "")}</code>
          <CopyButton text={participateLink} />
        </div>
        {isAdmin ? (
          <details className="more">
            <summary>Mon lien de créateur</summary>
            <p className="small muted" style={{ margin: "0 0 8px" }}>
              Pour gérer le défi depuis un autre téléphone. Garde-le pour toi.
            </p>
            <div className="share-box">
              <code>{adminLink.replace(/^https?:\/\//, "")}</code>
              <CopyButton text={adminLink} />
            </div>
          </details>
        ) : (
          <Link className="btn big" href={`/d/${id}/participer`}>
            Participer au défi
          </Link>
        )}
      </section>

      {isAdmin && filming && (
        <div className="card stack">
          <div className="agenda-head">
            <h2>Épisode 0 : l&apos;annonce</h2>
            <button type="button" className="small secondary" onClick={() => setOpenKit(openKit === "teaser" ? null : "teaser")}>
              {openKit === "teaser" ? "Masquer" : "Voir le kit"}
            </button>
          </div>
          <p className="small muted">À poster avant le jour 1 : ça annonce le défi et ramène des demandes.</p>
          {openKit === "teaser" &&
            (() => {
              const kit = buildTeaserKit(format, base);
              return <KitPanel kit={kit} card={cardFor("annonce", "J-1", fill(format.rule, base), "Envoie ta demande : lien en bio")} />;
            })()}
        </div>
      )}

      <div className="card">
        <h2>L&apos;agenda {format.secret ? "(les surprises se révèlent le jour J)" : ""}</h2>
        {view.agenda.map((day) => (
          <div key={day.day} className={`agenda-day ${day.day === view.today ? "today" : ""}`}>
            <div className="agenda-head">
              <span className="agenda-num">
                {format.id === "avent-humain" ? "Case" : "Jour"} {day.index} · <span className="muted">{formatDayShort(day.day)}</span>
                {day.day === view.today && <span className="badge" style={{ marginLeft: 8 }}>Aujourd&apos;hui</span>}
              </span>
            </div>

            {format.mode === "tirage" ? (
              <div className="stack" style={{ gap: 6, marginTop: 6 }}>
                {spinning === day.day ? (
                  <Wheel names={wheelNames} target={drawn?.name ?? null} onDone={() => finishDraw(day.day)} />
                ) : day.draw ? (
                  <div className="entry">
                    <div className="stack" style={{ gap: 2 }}>
                      <span className="who">{day.draw.from}</span>
                      <span>Mission : {day.draw.mission}</span>
                    </div>
                    {isAdmin && (
                      <div className="row">
                        {filming && (
                          <button type="button" className="small" onClick={() => setOpenKit(openKit === `d-${day.day}` ? null : `d-${day.day}`)}>
                            Kit vidéo
                          </button>
                        )}
                        <button type="button" className="small ghost" onClick={() => act({ action: "undraw", day: day.day })}>
                          Annuler le tirage
                        </button>
                      </div>
                    )}
                  </div>
                ) : isAdmin ? (
                  <div>
                    <button type="button" disabled={view.entryCount === 0 || spinning !== null} onClick={() => startDraw(day.day)}>
                      Lancer la roue
                    </button>
                  </div>
                ) : (
                  <span className="small muted">Tirage au sort le jour J…</span>
                )}
                {filming && isAdmin && openKit === `d-${day.day}` && drawKit(day)}
              </div>
            ) : day.entries.length === 0 ? (
              <p className="small muted" style={{ margin: "0.4rem 0 0" }}>
                Personne n&apos;a encore réservé ce {format.id === "avent-humain" ? "jour" : "créneau"}.
              </p>
            ) : (
              day.entries.map((e) => renderEntry(e, day))
            )}
          </div>
        ))}
      </div>

      {format.mode === "tirage" && view.reserve.length + view.agenda.reduce((n, d) => n + d.entries.length, 0) > 0 && (
        <div className="card stack">
          <h2>Dans la roue</h2>
          {[...view.agenda.flatMap((d) => d.entries), ...view.reserve].map((e) => renderEntry(e, null))}
        </div>
      )}

      {format.mode === "demandes" && view.reserve.length > 0 && (
        <div className="card stack">
          <h2>En réserve ({view.reserve.length})</h2>
          <p className="small muted">Plus de place ces jours-là : déplace-les ou garde-les pour une saison 2.</p>
          {view.reserve.map((e) => renderEntry(e, null))}
        </div>
      )}

      {isAdmin && filming && (
        <div className="card stack">
          <div className="agenda-head">
            <h2>Le récap final</h2>
            <button type="button" className="small secondary" onClick={() => setOpenKit(openKit === "finale" ? null : "finale")}>
              {openKit === "finale" ? "Masquer" : "Voir le kit"}
            </button>
          </div>
          {openKit === "finale" &&
            (() => {
              const kit = buildFinaleKit(format, base, highlights);
              return <KitPanel kit={kit} card={cardFor("recap", `${total} JOURS`, "Le récap", `${c.creatorName} l'a fait !`)} />;
            })()}
        </div>
      )}
    </main>
  );
}
