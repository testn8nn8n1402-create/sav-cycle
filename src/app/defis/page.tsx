import Link from "next/link";
import { Icon } from "@/components/Icon";
import { PACKS } from "@/lib/famille/challenges";
import { FamilyStart } from "./FamilyStart";

export const metadata = { title: "Défis en famille — Tribu" };

export default function DefisPage() {
  return (
    <main className="container narrow">
      <section className="hero simple">
        <h1>Des défis à faire en famille</h1>
        <p>Chaque jour, un petit défi tout simple à faire ensemble. Toute la famille coche ce qu&apos;elle a fait, et on garde la série.</p>
      </section>

      <FamilyStart />

      <section className="section">
        <div className="section-head">
          <h2>Les thèmes</h2>
          <span className="count">10 défis chacun</span>
        </div>
        <div className="pack-grid">
          {PACKS.map((p) => (
            <details key={p.id} className="more pack-preview" style={{ "--pack": p.color } as React.CSSProperties}>
              <summary>
                <span className="pack-swatch" aria-hidden />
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
                      <span>{c.how}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </details>
          ))}
        </div>
      </section>

      <Link href="/grands-defis" className="feature" style={{ borderBottom: "1px solid var(--line)" }}>
        <span className="tile-icon blue" aria-hidden>
          <Icon name="calendar" size={26} />
        </span>
        <span className="feature-text">
          <strong>Défis sur plusieurs jours</strong>
          <span>Une semaine du oui, un calendrier de l&apos;Avent en famille…</span>
        </span>
        <span className="go" aria-hidden>
          <Icon name="chevron" size={18} />
        </span>
      </Link>
    </main>
  );
}
