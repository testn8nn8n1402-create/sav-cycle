import Link from "next/link";
import { PACKS } from "@/lib/famille/challenges";
import { FamilyStart } from "./FamilyStart";

export const metadata = { title: "Défis en famille — Tribu" };

export default function DefisPage() {
  return (
    <main className="container narrow">
      <section className="hero simple">
        <h1>Des défis à faire en famille</h1>
        <p>
          Chaque jour, un petit défi tout simple à faire ensemble. Toute la famille coche ce qu&apos;elle a fait, et on essaie de
          garder la série le plus longtemps possible 🔥
        </p>
      </section>

      <FamilyStart />

      <section className="stack" style={{ marginTop: 8 }}>
        <h2>Les {PACKS.length} thèmes (10 défis chacun)</h2>
        {PACKS.map((p) => (
          <details key={p.id} className="card more pack-preview">
            <summary>
              <span aria-hidden>{p.emoji}</span> <strong>{p.name}</strong>
              <span className="muted"> · {p.tagline}</span>
              <span className="see">Voir les 10 défis</span>
            </summary>
            <ol className="pack-list">
              {p.challenges.map((c) => (
                <li key={c.id}>
                  <strong>
                    {c.emoji} {c.title}
                  </strong>{" "}
                  <span className="muted">{c.how}</span>
                </li>
              ))}
            </ol>
          </details>
        ))}
      </section>

      <Link href="/grands-defis" className="big-choice" style={{ marginTop: 12 }}>
        <span className="big-emoji" aria-hidden>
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
