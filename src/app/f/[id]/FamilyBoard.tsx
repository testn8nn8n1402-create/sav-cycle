"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Avatar, AvatarStack } from "@/components/Avatar";
import { CopyButton } from "@/components/CopyButton";
import { Icon } from "@/components/Icon";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { api, meKey, readLocal, rememberRecent, takeAdminToken, writeLocal } from "@/lib/client";
import { challengeMessage, familyInviteMessage } from "@/lib/messages";
import { platform } from "@/lib/platform";
import { formatDayShort } from "@/lib/dates";
import { listFr } from "@/lib/scheduler/engine";
import { getFamilyChallenge, getPack, PACKS } from "@/lib/famille/challenges";
import type { BoardView, Completion, Idea } from "@/lib/famille/types";

const IDEA_PREFIX = "idee:";

interface Shown {
  id: string;
  emoji: string;
  title: string;
  how: string;
  time: string | null;
  packId: string | null;
  /** Défi proposé par quelqu'un de la famille */
  from?: string;
}

/** Couleurs du thème, transmises au CSS par des variables. */
function packStyle(packId: string | null): React.CSSProperties {
  const p = packId ? getPack(packId) : undefined;
  const color = p?.color ?? "#17181c";
  const soft = p?.soft ?? "#f4f4f1";
  return { "--pack": color, "--pack-soft": soft } as React.CSSProperties;
}

function shownChallenge(id: string, ideas: Idea[]): Shown | null {
  if (id.startsWith(IDEA_PREFIX)) {
    const idea = ideas.find((i) => i.id === id.slice(IDEA_PREFIX.length));
    if (!idea) return null;
    return { id, emoji: "", title: idea.text, how: `Proposé par ${idea.from}${idea.to ? ` pour ${idea.to}` : ""}`, time: null, packId: null, from: idea.from };
  }
  const c = getFamilyChallenge(id);
  return c ? { id, emoji: c.emoji, title: c.title, how: c.how, time: c.time, packId: c.packId } : null;
}

function doneLine(c: Completion, today: string): string {
  const when = c.day === today ? "aujourd'hui" : `le ${formatDayShort(c.day)}`;
  return `Fait ${when} par ${listFr(c.by)}`;
}

export function FamilyBoard({ id }: { id: string }) {
  const [view, setView] = useState<BoardView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [typingName, setTypingName] = useState(false);
  const [origin, setOrigin] = useState("");
  const [isNew, setIsNew] = useState(false);
  const [skip, setSkip] = useState(0);
  const [packTab, setPackTab] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [marking, setMarking] = useState<{ challengeId: string; names: string[]; extra: string } | null>(null);
  const [cheer, setCheer] = useState<string | null>(null);
  const [ideaText, setIdeaText] = useState("");
  const [ideaTo, setIdeaTo] = useState("");
  const [busy, setBusy] = useState(false);

  const headers = useCallback((): Record<string, string> => (adminToken ? { "x-admin-token": adminToken } : {}), [adminToken]);

  useEffect(() => {
    const token = takeAdminToken("famille", id);
    setAdminToken(token);
    setOrigin(platform.origin());
    setMe(readLocal<string>(meKey("famille", id)));
    const params = platform.search();
    if (params.get("nouveau")) {
      setIsNew(true);
      params.delete("nouveau");
      platform.replaceSearch(params);
    }
    api<BoardView>(`/api/familles/${id}`, { headers: token ? { "x-admin-token": token } : {} })
      .then((v) => {
        setView(v);
        rememberRecent("famille", id, v.board.familyName);
      })
      .catch((e) => setError((e as Error).message));
  }, [id]);

  async function act(body: Record<string, unknown>): Promise<BoardView | null> {
    setBusy(true);
    setError(null);
    try {
      const v = await api<BoardView>(`/api/familles/${id}`, { body, headers: headers() });
      setView(v);
      return v;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function join(name: string) {
    const clean = name.trim();
    if (!clean) return;
    if (await act({ action: "join", name: clean })) {
      writeLocal(meKey("famille", id), clean);
      setMe(clean);
    }
  }

  function startMarking(challengeId: string) {
    setCheer(null);
    setMarking({ challengeId, names: me ? [me] : [], extra: "" });
  }

  async function confirmMarking() {
    if (!marking) return;
    const names = [...marking.names, ...(marking.extra.trim() ? [marking.extra.trim()] : [])];
    const v = await act({ action: "done", challengeId: marking.challengeId, by: names });
    if (v) {
      setMarking(null);
      setOpen(null);
      setCheer(v.streak > 1 ? `Bravo ! ${v.streak} jours de suite, la série continue.` : "Bravo, défi réussi ! Revenez demain pour le suivant.");
    }
  }

  if (error && !view) {
    return (
      <main className="container narrow">
        <p className="error">{error}</p>
        <Link href="/defis">Créer un carnet de défis</Link>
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

  const { board, today, completions, ideas, members } = view;
  const link = `${origin}/f/${id}`;

  // Identité : une seule question, en touchant son prénom.
  if (!me) {
    return (
      <main className="container narrow">
        <section className="hero simple">
          <h1>{board.familyName}</h1>
          <p>Chaque jour, un petit défi à faire en famille. Pour commencer, qui êtes-vous&nbsp;?</p>
        </section>
        {members.length > 0 && !typingName && (
          <>
            <div className="name-list">
              {members.map((m) => (
                <button key={m} type="button" className="name-button" disabled={busy} onClick={() => join(m)}>
                  <Avatar name={m} />
                  {m}
                  <Icon name="chevron" size={18} />
                </button>
              ))}
            </div>
            <button type="button" className="ghost" style={{ marginTop: 8 }} onClick={() => setTypingName(true)}>
              Je ne suis pas dans la liste
            </button>
          </>
        )}
        {(members.length === 0 || typingName) && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void join(nameInput);
            }}
          >
            <label className="field">
              Votre prénom
              <input type="text" placeholder="Ex. Sam" value={nameInput} onChange={(e) => setNameInput(e.target.value)} maxLength={40} autoFocus />
            </label>
            <button type="submit" className="big" disabled={busy || !nameInput.trim()}>
              Entrer
            </button>
          </form>
        )}
        {error && <p className="error" style={{ marginTop: 12 }}>{error}</p>}
      </main>
    );
  }

  const daily = view.daily.map((cid) => shownChallenge(cid, ideas)).filter((x): x is Shown => x !== null);
  const todays = daily.length ? daily[skip % daily.length] : null;
  const todaysDone = todays ? completions[todays.id] : undefined;
  const todaysPack = todays?.packId ? getPack(todays.packId) : undefined;
  const packDone = (pid: string) => getPack(pid)?.challenges.filter((c) => completions[c.id]).length ?? 0;
  const propose = (s: Shown) => challengeMessage(s, null, link);

  const streakLine = view.doneToday
    ? "La série continue. Revenez demain pour un nouveau défi."
    : view.streak > 0
      ? "Faites un défi aujourd'hui pour garder la série."
      : "Faites votre premier défi aujourd'hui.";

  const invite = (
    <section className={isNew ? "card highlight stack" : "section stack"}>
      {isNew && <p className="success">Votre carnet est prêt.</p>}
      <h2>{isNew ? "Invitez la famille" : "Inviter la famille"}</h2>
      <p className="muted" style={{ margin: 0 }}>
        Tout le monde voit les mêmes défis et coche ceux qu&apos;il a faits. Pas de compte, rien à installer.
      </p>
      <WhatsAppButton text={familyInviteMessage(board.familyName, link)} className="btn big whatsapp">
        Envoyer sur WhatsApp
      </WhatsAppButton>
      <div className="share-box">
        <code>{link.replace(/^https?:\/\//, "")}</code>
        <CopyButton text={link} label="Copier" />
      </div>
    </section>
  );

  const markingPanel = (challengeId: string) =>
    marking?.challengeId === challengeId && (
      <div className="marking stack">
        <strong>Qui a participé&nbsp;?</strong>
        <div className="chip-row">
          {[...new Set([me, ...members])].map((m) => (
            <button
              key={m}
              type="button"
              className={`chip big-chip ${marking.names.includes(m) ? "on" : ""}`}
              aria-pressed={marking.names.includes(m)}
              onClick={() => setMarking((s) => (s ? { ...s, names: s.names.includes(m) ? s.names.filter((x) => x !== m) : [...s.names, m] } : s))}
            >
              {marking.names.includes(m) && <Icon name="check" size={16} />}
              {m}
            </button>
          ))}
        </div>
        <input
          type="text"
          aria-label="Quelqu'un d'autre"
          placeholder="Quelqu'un d'autre ? Son prénom"
          value={marking.extra}
          maxLength={40}
          onChange={(e) => setMarking((s) => (s ? { ...s, extra: e.target.value } : s))}
        />
        <div className="nav-buttons" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <button type="button" className="secondary" onClick={() => setMarking(null)}>
            Annuler
          </button>
          <button type="button" disabled={busy || (marking.names.length === 0 && !marking.extra.trim())} onClick={confirmMarking}>
            Valider
          </button>
        </div>
      </div>
    );

  const challengeRow = (s: Shown) => {
    const done = completions[s.id];
    const isOpen = open === s.id || marking?.challengeId === s.id;
    return (
      <div key={s.id} className={`challenge-row ${done ? "done" : ""}`}>
        <div className="challenge-line">
          {s.from ? (
            <Avatar name={s.from} />
          ) : (
            <span className="c-emoji" aria-hidden>
              {s.emoji}
            </span>
          )}
          <button type="button" className="c-text" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.id)}>
            <strong>{s.title}</strong>
            <span>{done ? doneLine(done, today) : s.time ? s.time : s.how}</span>
          </button>
          <button
            type="button"
            className="c-check"
            aria-pressed={Boolean(done)}
            aria-label={done ? `${s.title} : fait. Annuler ?` : `${s.title} : on l'a fait`}
            disabled={busy}
            onClick={() => {
              if (done) {
                if (platform.confirm(`« ${s.title} » n'est pas fait ?`)) void act({ action: "undo", challengeId: s.id });
              } else {
                setOpen(s.id);
                startMarking(s.id);
              }
            }}
          >
            <Icon name="check" size={22} />
          </button>
        </div>
        {isOpen && (
          <div className="challenge-more">
            {marking?.challengeId === s.id ? (
              markingPanel(s.id)
            ) : (
              <>
                {!s.from && <p>{s.how}</p>}
                {!done && (
                  <WhatsAppButton text={propose(s)} className="btn small whatsapp">
                    Proposer sur WhatsApp
                  </WhatsAppButton>
                )}
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <main className="container narrow">
      <section className="hero simple" style={{ paddingBottom: 16 }}>
        <h1>{board.familyName}</h1>
        <div className="byline">
          <AvatarStack names={[me, ...members.filter((m) => m !== me)]} max={5} />
          <span>Bonjour {me}</span>
        </div>
      </section>

      <div className="stats">
        <div className={`stat ${view.streak > 0 ? "fire" : ""}`}>
          <span className="stat-num">{view.streak}</span>
          <span className="stat-label">{view.streak > 1 ? "jours de suite" : "jour de suite"}</span>
        </div>
        <div className="stat done">
          <span className="stat-num">{view.total}</span>
          <span className="stat-label">{view.total > 1 ? "défis réussis" : "défi réussi"}</span>
        </div>
        <div className="stat people">
          <span className="stat-num">{members.length}</span>
          <span className="stat-label">dans la famille</span>
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {cheer && <p className="success cheer">{cheer}</p>}

      {isNew && invite}

      <section className="today-card" style={packStyle(todays?.packId ?? null)}>
        <div className="today-top">
          <span className="label">Le défi du jour</span>
          {todays && <span className="theme">{todaysPack ? todaysPack.name : "Idée de la famille"}</span>}
        </div>
        {!todays ? (
          <p style={{ margin: 0 }}>Vous avez fait tous les défis de vos thèmes. Proposez-en de nouveaux plus bas.</p>
        ) : (
          <>
            <div className="today-main">
              {todays.from ? (
                <span className="today-emoji">
                  <Avatar name={todays.from} size="lg" />
                </span>
              ) : (
                <span className="today-emoji" aria-hidden>
                  {todays.emoji}
                </span>
              )}
              <div>
                <h2 className="today-title">{todays.title}</h2>
                <p className="today-how">{todays.how}</p>
                {todays.time && (
                  <span className="time-chip">
                    <Icon name="clock" size={16} />
                    {todays.time}
                  </span>
                )}
              </div>
            </div>
            {todaysDone ? (
              <div className="today-actions">
                <p className="success" style={{ margin: 0 }}>
                  {doneLine(todaysDone, today)}
                </p>
                {daily.length > 1 && (
                  <button type="button" className="secondary" onClick={() => setSkip((n) => n + 1)}>
                    Encore envie ? Un autre défi
                  </button>
                )}
              </div>
            ) : marking?.challengeId === todays.id ? (
              markingPanel(todays.id)
            ) : (
              <div className="today-actions">
                <button type="button" className="big" onClick={() => startMarking(todays.id)}>
                  <Icon name="check" />
                  On l&apos;a fait
                </button>
                <div className="split">
                  <WhatsAppButton text={propose(todays)} className="btn whatsapp">
                    Proposer
                  </WhatsAppButton>
                  <button type="button" className="secondary" disabled={daily.length < 2} onClick={() => setSkip((n) => n + 1)}>
                    Un autre
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
      <p className="muted small" style={{ margin: "-20px 0 32px" }}>
        {streakLine}
      </p>

      <section className="section">
        <div className="section-head">
          <h2>Notre tableau</h2>
          <span className="count">{view.total} sur {board.packIds.length * 10}</span>
        </div>
        <div className="chart">
          {board.packIds.map((pid) => {
            const p = getPack(pid);
            if (!p) return null;
            const n = packDone(pid);
            const isOpen = packTab === pid;
            return (
              <div key={pid} className="chart-theme" style={packStyle(pid)}>
                <button
                  type="button"
                  className="chart-row"
                  aria-expanded={isOpen}
                  onClick={() => {
                    setPackTab(isOpen ? null : pid);
                    setOpen(null);
                  }}
                >
                  <span className="chart-name">{p.name}</span>
                  <span className="chart-count">
                    {n === 10 ? "terminé" : `${n}/10`}
                  </span>
                  <span className="stickers" aria-hidden>
                    {p.challenges.map((c) => (
                      <span key={c.id} className={completions[c.id] ? "done" : ""} />
                    ))}
                  </span>
                </button>
                {isOpen && (
                  <div className="challenge-list">
                    {p.challenges.map((c) => challengeRow({ id: c.id, emoji: c.emoji, title: c.title, how: c.how, time: c.time, packId: c.packId }))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="section">
        <h2 style={{ marginBottom: 10 }}>Les idées de la famille</h2>
        {ideas.length === 0 && <p className="muted">Pas encore d&apos;idée. Proposez la première.</p>}
        {ideas.length > 0 && (
          <div className="challenge-list" style={{ borderBottom: "1px solid var(--line)", padding: 0, marginBottom: 16 }}>
            {ideas.map((i) => challengeRow(shownChallenge(IDEA_PREFIX + i.id, ideas)!))}
          </div>
        )}
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act({ action: "propose", from: me, to: ideaTo || null, text: ideaText })) {
              setIdeaText("");
              setIdeaTo("");
              setCheer("Merci, votre idée est ajoutée au carnet.");
            }
          }}
        >
          <label className="field">
            Proposer un défi
            <input type="text" placeholder="Ex. Une crêpe party dimanche" value={ideaText} maxLength={200} onChange={(e) => setIdeaText(e.target.value)} />
          </label>
          <label className="field">
            Pour qui&nbsp;?
            <select value={ideaTo} onChange={(e) => setIdeaTo(e.target.value)}>
              <option value="">Toute la famille</option>
              {members
                .filter((m) => m !== me)
                .map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
            </select>
          </label>
          <button type="submit" className="secondary" disabled={busy || ideaText.trim().length < 3}>
            <Icon name="plus" />
            Ajouter au carnet
          </button>
        </form>
      </section>

      {view.leaderboard.length > 0 && (
        <section className="section">
          <h2 style={{ marginBottom: 10 }}>Qui en a fait le plus&nbsp;?</h2>
          <ol className="leaderboard">
            {view.leaderboard.slice(0, 10).map((l, i) => (
              <li key={l.name}>
                <span className="medal">{i + 1}</span>
                <Avatar name={l.name} size="sm" />
                <span className="lb-name">{l.name}</span>
                <span className="lb-count">
                  {l.count} défi{l.count > 1 ? "s" : ""}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {!isNew && invite}

      <details className="card more">
        <summary>Réglages</summary>
        <div className="stack" style={{ marginTop: 8 }}>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              writeLocal(meKey("famille", id), null);
              setMe(null);
            }}
          >
            Je ne suis pas {me}
          </button>
          {view.isAdmin && (
            <>
              <strong>Thèmes du carnet</strong>
              <div className="chip-row">
                {PACKS.map((p) => {
                  const on = board.packIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`chip big-chip ${on ? "on" : ""}`}
                      aria-pressed={on}
                      disabled={busy || (on && board.packIds.length === 1)}
                      onClick={() => act({ action: "packs", packIds: on ? board.packIds.filter((x) => x !== p.id) : [...board.packIds, p.id] })}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
              {ideas.length > 0 && (
                <>
                  <strong>Supprimer une idée</strong>
                  {ideas.map((i) => (
                    <div key={i.id} className="idea-admin">
                      <span className="small">
                        {i.text} <span className="muted">({i.from})</span>
                      </span>
                      <button type="button" className="small ghost" disabled={busy} onClick={() => act({ action: "delete-idea", ideaId: i.id })}>
                        Supprimer
                      </button>
                    </div>
                  ))}
                </>
              )}
              {adminToken && (
                <>
                  <strong>Votre lien de créateur, à garder pour vous</strong>
                  <div className="share-box">
                    <code>{`${link}?admin=${adminToken}`.replace(/^https?:\/\//, "")}</code>
                    <CopyButton text={`${link}?admin=${adminToken}`} />
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </details>
    </main>
  );
}
