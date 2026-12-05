import Link from "next/link";
import { PACKS } from "@/lib/famille/challenges";
import { FamilyStart } from "./FamilyStart";

export const metadata = { title: "Défis en famille — Tribu" };

export default function DefisPage() {
  return (
    <main className="container narrow">
      <section className="hero simple">
        <h1>Des défis à faire en famille</h1>
        <p>Chaque jour, un petit défi tout simple à faire ensemble. Toute la famille coche ce qu&apos;elle a fait, et on garde la série 🔥</p>
      </section>

      <FamilyStart />

      <section className="stack" style={{ marginBottom: 16 }}>
        <h2>Les {PACKS.length} thèmes, 10 défis chacun</h2>
        <div className="pack-grid">
          {PACKS.map((p) => (
            <details key={p.id} className="more pack-preview" style={{ "--pack-soft": p.soft } as React.CSSProperties}>
              <summary>
                <span className="pack-icon" aria-hidden>
                  {p.emoji}
                </span>
                <span className="pack-name">
                  <strong>{p.name}</strong>
                  <small>{p.tagline}</small>
                </span>
              </summary>
              <ol className="pack-list">
                {p.challenges.map((c) => (
                  <li key={c.id}>
                    <span className="pl-emoji" aria-hidden>
                      {c.emoji}
                    </span>
                    <span className="pl-text">
                      <strong>{c.title}</strong>
                      <span className="muted small">{c.how}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </details>
          ))}
        </div>
      </section>

      <Link href="/grands-defis" className="big-choice">
        <span className="big-emoji rose" aria-hidden>
          🗓️
        </span>
        <span className="big-text">
          <strong>Défis sur plusieurs jours</strong>
          <span>Yes Week, calendrier de l&apos;Avent humain, roulette de la famille…</span>
        </span>
        <span className="chev" aria-hidden>
          ›
        </span>
      </Link>
    </main>
  );
}
