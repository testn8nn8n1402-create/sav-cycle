"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CopyButton } from "@/components/CopyButton";
import { api, meKey, readLocal, rememberRecent, takeAdminToken, whatsappLink, writeLocal } from "@/lib/client";
import { platform } from "@/lib/platform";
import { formatDayShort } from "@/lib/dates";
import { listFr } from "@/lib/scheduler/engine";
import { getFamilyChallenge, getPack, PACKS } from "@/lib/famille/challenges";
import type { BoardView, Completion, Idea } from "@/lib/famille/types";

const IDEA_PREFIX = "idee:";
const MEDALS = ["🥇", "🥈", "🥉"];

interface Shown {
  id: string;
  emoji: string;
  title: string;
  how: string;
  time: string | null;
}

function shownChallenge(id: string, ideas: Idea[]): Shown | null {
  if (id.startsWith(IDEA_PREFIX)) {
    const idea = ideas.find((i) => i.id === id.slice(IDEA_PREFIX.length));
    if (!idea) return null;
    return { id, emoji: "💡", title: idea.text, how: `Proposé par ${idea.from}${idea.to ? ` pour ${idea.to}` : ""}`, time: null };
  }
  const c = getFamilyChallenge(id);
  return c ? { id, emoji: c.emoji, title: c.title, how: c.how, time: c.time } : null;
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
        setPackTab(v.board.packIds[0] ?? null);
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
      setCheer(v.streak > 1 ? `Bravo ! 🎉 ${v.streak} jours de suite, la série continue !` : "Bravo ! 🎉 Défi réussi. Revenez demain pour le suivant !");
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
  const inviteText = `🎲 On lance les défis en famille ! Chaque jour, un petit défi tout simple à faire ensemble. Rejoins le carnet « ${board.familyName} » : ${link}`;
  const proposeText = (s: Shown, to?: string) =>
    `${s.emoji} Défi pour ${to ?? "toi"} : « ${s.title} » ! ${s.id.startsWith(IDEA_PREFIX) ? "" : s.how + " "}On le fait ensemble ? ${link}`;

  // Identité : une seule question, en touchant son prénom.
  if (!me) {
    return (
      <main className="container narrow">
        <section className="hero simple">
          <p className="kicker">Carnet de défis</p>
          <h1>{board.familyName}</h1>
          <p>Chaque jour, un petit défi à faire en famille. Pour commencer, qui êtes-vous ?</p>
        </section>
        <div className="card stack">
          {members.length > 0 && !typingName && (
            <>
              <p className="muted" style={{ margin: 0 }}>
                Touchez votre prénom :
              </p>
              {members.map((m) => (
                <button key={m} type="button" className="name-button" disabled={busy} onClick={() => join(m)}>
                  {m}
                </button>
              ))}
              <button type="button" className="ghost" onClick={() => setTypingName(true)}>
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
              <input type="text" placeholder="Votre prénom" value={nameInput} onChange={(e) => setNameInput(e.target.value)} maxLength={40} autoFocus />
              <button type="submit" className="big" disabled={busy || !nameInput.trim()}>
                Entrer
              </button>
            </form>
          )}
          {error && <p className="error">{error}</p>}
        </div>
      </main>
    );
  }

  const daily = view.daily.map((cid) => shownChallenge(cid, ideas)).filter((x): x is Shown => x !== null);
  const todays = daily.length ? daily[skip % daily.length] : null;
  const todaysDone = todays ? completions[todays.id] : undefined;
  const activePack = getPack(packTab ?? "") ?? getPack(board.packIds[0]);
  const packDone = (pid: string) => getPack(pid)?.challenges.filter((c) => completions[c.id]).length ?? 0;

  const streakLine = view.doneToday
    ? "La série continue ! Revenez demain pour un nouveau défi."
    : view.streak > 0
      ? "Faites un défi aujourd'hui pour garder la série !"
      : "Faites votre premier défi aujourd'hui !";

  const shareCard = (
    <div className={`card stack ${isNew ? "highlight" : ""}`}>
      {isNew && <p className="success">Votre carnet est prêt ! 👍</p>}
      <h2>{isNew ? "Maintenant, invitez la famille" : "Inviter la famille"}</h2>
      <p className="muted" style={{ margin: 0 }}>
        Tout le monde voit les mêmes défis et peut cocher ceux qu&apos;il a faits. Pas besoin de compte.
      </p>
      <a className="btn big whatsapp" href={whatsappLink(inviteText)} target="_blank" rel="noreferrer">
        Envoyer sur WhatsApp
      </a>
      <div className="share-box">
        <code>{link}</code>
        <CopyButton text={link} label="Copier le lien" />
      </div>
    </div>
  );

  const markingPanel = (challengeId: string) =>
    marking?.challengeId === challengeId && (
      <div className="marking stack">
        <strong>Qui a participé ?</strong>
        <div className="row">
          {[...new Set([me, ...members])].map((m) => (
            <button
              key={m}
              type="button"
              className={`chip big-chip ${marking.names.includes(m) ? "on" : ""}`}
              aria-pressed={marking.names.includes(m)}
              onClick={() =>
                setMarking((s) => (s ? { ...s, names: s.names.includes(m) ? s.names.filter((x) => x !== m) : [...s.names, m] } : s))
              }
            >
              {marking.names.includes(m) ? "✓ " : ""}
              {m}
            </button>
          ))}
        </div>
        <input
          type="text"
          placeholder="Quelqu'un d'autre ? Écrivez son prénom"
          value={marking.extra}
          maxLength={40}
          onChange={(e) => setMarking((s) => (s ? { ...s, extra: e.target.value } : s))}
        />
        <div className="nav-buttons">
          <button type="button" className="ghost" onClick={() => setMarking(null)}>
            Annuler
          </button>
          <button type="button" disabled={busy || (marking.names.length === 0 && !marking.extra.trim())} onClick={confirmMarking}>
            Valider ✓
          </button>
        </div>
      </div>
    );

  const challengeRow = (s: Shown) => {
    const done = completions[s.id];
    const isOpen = open === s.id;
    return (
      <div key={s.id} className={`challenge-row ${done ? "done" : ""}`}>
        <button type="button" className="challenge-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.id)}>
          <span className="check" aria-hidden>
            {done ? "✓" : ""}
          </span>
          <span className="challenge-text">
            <strong>
              {s.emoji} {s.title}
            </strong>
            <span className="muted small">{done ? doneLine(done, today) : s.how}</span>
          </span>
          <span className="chev" aria-hidden>
            {isOpen ? "–" : "+"}
          </span>
        </button>
        {isOpen && (
          <div className="challenge-actions stack">
            {done ? (
              <>
                <p style={{ margin: 0 }}>{s.how}</p>
                <button type="button" className="small ghost" disabled={busy} onClick={() => act({ action: "undo", challengeId: s.id })}>
                  Ce n&apos;est pas fait finalement (annuler)
                </button>
              </>
            ) : marking?.challengeId === s.id ? (
              markingPanel(s.id)
            ) : (
              <>
                {s.time && <span className="muted small">⏱️ {s.time}</span>}
                <div className="row">
                  <button type="button" onClick={() => startMarking(s.id)}>
                    ✓ On l&apos;a fait !
                  </button>
                  <a className="btn whatsapp" href={whatsappLink(proposeText(s))} target="_blank" rel="noreferrer">
                    Proposer à quelqu&apos;un
                  </a>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <main className="container narrow">
      <section className="hero simple">
        <p className="kicker">Carnet de défis · bonjour {me} 👋</p>
        <h1>{board.familyName}</h1>
        <div className="stats">
          <div className="stat">
            <span className="stat-num">🔥 {view.streak}</span>
            <span className="stat-label">{view.streak > 1 ? "jours de suite" : "jour de suite"}</span>
          </div>
          <div className="stat">
            <span className="stat-num">✅ {view.total}</span>
            <span className="stat-label">{view.total > 1 ? "défis réussis" : "défi réussi"}</span>
          </div>
          <div className="stat">
            <span className="stat-num">👨‍👩‍👧 {members.length}</span>
            <span className="stat-label">{members.length > 1 ? "membres" : "membre"}</span>
          </div>
        </div>
        <p style={{ marginTop: 10 }}>{streakLine}</p>
      </section>

      {error && <p className="error">{error}</p>}
      {cheer && <p className="success cheer">{cheer}</p>}

      {isNew && shareCard}

      <div className="card today-card stack">
        <p className="kicker">Le défi du jour</p>
        {!todays ? (
          <p className="big-note">Bravo, vous avez fait tous les défis de vos thèmes ! Proposez-en de nouveaux plus bas 👇</p>
        ) : (
          <>
            <div className="today-emoji" aria-hidden>
              {todays.emoji}
            </div>
            <h2 className="today-title">{todays.title}</h2>
            <p className="today-how">{todays.how}</p>
            {todays.time && <span className="time-chip">⏱️ {todays.time}</span>}
            {todaysDone ? (
              <>
                <p className="success" style={{ margin: 0 }}>
                  ✓ {doneLine(todaysDone, today)}
                </p>
                {daily.length > 1 && (
                  <button type="button" className="ghost" onClick={() => setSkip((n) => n + 1)}>
                    Encore envie ? Un autre défi →
                  </button>
                )}
              </>
            ) : marking?.challengeId === todays.id ? (
              markingPanel(todays.id)
            ) : (
              <div className="stack" style={{ gap: 10 }}>
                <button type="button" className="big" onClick={() => startMarking(todays.id)}>
                  ✓ On l&apos;a fait !
                </button>
                <a className="btn big whatsapp" href={whatsappLink(proposeText(todays))} target="_blank" rel="noreferrer">
                  Le proposer à quelqu&apos;un
                </a>
                {daily.length > 1 && (
                  <button type="button" className="ghost" onClick={() => setSkip((n) => n + 1)}>
                    Pas aujourd&apos;hui ? Un autre défi →
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <div className="card stack">
        <h2>Tous nos défis</h2>
        <div className="pack-tabs" role="tablist">
          {board.packIds.map((pid) => {
            const p = getPack(pid);
            if (!p) return null;
            return (
              <button
                key={pid}
                type="button"
                role="tab"
                aria-selected={activePack?.id === pid}
                className={`pack-tab ${activePack?.id === pid ? "on" : ""}`}
                onClick={() => {
                  setPackTab(pid);
                  setOpen(null);
                }}
              >
                <span aria-hidden>{p.emoji}</span> {p.name}
                <span className="pack-count">{packDone(pid)}/10</span>
              </button>
            );
          })}
        </div>
        {activePack && (
          <>
            <div className="progress" aria-label={`${packDone(activePack.id)} défis faits sur 10`}>
              <div style={{ width: `${packDone(activePack.id) * 10}%` }} />
            </div>
            <p className="muted small" style={{ margin: 0 }}>
              {packDone(activePack.id) === 10
                ? `🏆 Thème « ${activePack.name} » terminé, bravo la famille !`
                : `${packDone(activePack.id)} sur 10 · ${activePack.tagline}`}
            </p>
            <div className="challenge-list">
              {activePack.challenges.map((c) => challengeRow({ id: c.id, emoji: c.emoji, title: c.title, how: c.how, time: c.time }))}
            </div>
          </>
        )}
      </div>

      <div className="card stack">
        <h2>💡 Les défis proposés par la famille</h2>
        {ideas.length === 0 && <p className="muted" style={{ margin: 0 }}>Pas encore de proposition. Soyez le premier !</p>}
        <div className="challenge-list">{ideas.map((i) => challengeRow(shownChallenge(IDEA_PREFIX + i.id, ideas)!))}</div>
        <form
          className="stack propose"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act({ action: "propose", from: me, to: ideaTo || null, text: ideaText })) {
              setIdeaText("");
              setIdeaTo("");
              setCheer("Merci ! Votre défi est ajouté au carnet 💡");
            }
          }}
        >
          <strong>Proposer un défi</strong>
          <input
            type="text"
            placeholder="Ex. Faire une crêpe party dimanche"
            value={ideaText}
            maxLength={200}
            onChange={(e) => setIdeaText(e.target.value)}
          />
          <label className="field">
            Pour qui ?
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
            Ajouter au carnet
          </button>
        </form>
      </div>

      {view.leaderboard.length > 0 && (
        <div className="card stack">
          <h2>🏅 Qui a fait le plus de défis ?</h2>
          <ol className="leaderboard">
            {view.leaderboard.slice(0, 10).map((l, i) => (
              <li key={l.name}>
                <span className="medal" aria-hidden>
                  {MEDALS[i] ?? `${i + 1}.`}
                </span>
                <span className="lb-name">{l.name}</span>
                <span className="lb-count">
                  {l.count} défi{l.count > 1 ? "s" : ""}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {!isNew && shareCard}

      <details className="card more">
        <summary>⚙️ Réglages</summary>
        <div className="stack" style={{ marginTop: 12 }}>
          <button
            type="button"
            className="ghost"
            onClick={() => {
              writeLocal(meKey("famille", id), null);
              setMe(null);
            }}
          >
            Je ne suis pas {me} (changer de prénom)
          </button>
          {view.isAdmin && (
            <>
              <strong>Thèmes du carnet</strong>
              <div className="row">
                {PACKS.map((p) => {
                  const on = board.packIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`chip big-chip ${on ? "on" : ""}`}
                      aria-pressed={on}
                      disabled={busy || (on && board.packIds.length === 1)}
                      onClick={() =>
                        act({ action: "packs", packIds: on ? board.packIds.filter((x) => x !== p.id) : [...board.packIds, p.id] })
                      }
                    >
                      {p.emoji} {p.name}
                    </button>
                  );
                })}
              </div>
              {ideas.length > 0 && (
                <>
                  <strong>Supprimer une proposition</strong>
                  {ideas.map((i) => (
                    <div key={i.id} className="row" style={{ justifyContent: "space-between" }}>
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
                  <strong>Votre lien de créateur (à garder pour vous)</strong>
                  <div className="share-box">
                    <code>{`${link}?admin=${adminToken}`}</code>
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
