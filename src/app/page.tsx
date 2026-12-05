import Link from "next/link";
import { Icon } from "@/components/Icon";
import { MonthCalendar, type CalDay } from "@/components/MonthCalendar";
import { RecentList } from "@/components/RecentList";

/** Exemple : Noël en famille, 7 personnes. Le nombre de présents par jour. */
const SAMPLE: Record<string, number> = {
  "2026-12-19": 4,
  "2026-12-20": 5,
  "2026-12-21": 2,
  "2026-12-22": 2,
  "2026-12-23": 3,
  "2026-12-24": 6,
  "2026-12-25": 5,
  "2026-12-26": 7,
  "2026-12-27": 6,
  "2026-12-28": 3,
  "2026-12-29": 2,
  "2026-12-30": 3,
};

function sampleDay(d: string): CalDay {
  const n = SAMPLE[d] ?? 0;
  return { heat: n / 7, label: `${n}/7`, circled: d === "2026-12-26" };
}

export default function Home() {
  return (
    <main className="container narrow">
      <section className="home-hero">
        <h1>Trouvez le jour où toute la famille est là.</h1>
        <p>Chacun coche ses jours libres sur son téléphone. Tribu entoure le meilleur jour.</p>
      </section>

      <div className="showcase" aria-label="Exemple : le repas de Noël">
        <div className="showcase-head">
          <strong>Repas de Noël</strong>
          <span className="muted small">7 personnes</span>
        </div>
        <MonthCalendar start="2026-12-19" end="2026-12-30" day={sampleDay} />
        <p className="showcase-note">
          Le <strong>samedi 26</strong>, tout le monde peut venir.
        </p>
      </div>

      <div className="actions" style={{ marginBottom: 32 }}>
        <Link href="/planifier" className="btn big">
          Trouver un jour
        </Link>
      </div>

      <RecentList />

      <section className="section">
        <h2 style={{ marginBottom: 12 }}>Aussi dans Tribu</h2>
        <Link href="/defis" className="feature">
          <span>
            <strong>Des défis à faire en famille</strong>
            <span>Un petit défi par jour, 70 idées toutes simples à cocher ensemble.</span>
          </span>
          <span className="go" aria-hidden>
            <Icon name="chevron" size={18} />
          </span>
        </Link>
        <Link href="/grands-defis" className="feature">
          <span>
            <strong>Défis sur plusieurs jours</strong>
            <span>Une semaine du oui, un calendrier de l&apos;Avent en famille…</span>
          </span>
          <span className="go" aria-hidden>
            <Icon name="chevron" size={18} />
          </span>
        </Link>
      </section>

      <section className="section">
        <h2 style={{ marginBottom: 14 }}>Comment ça marche</h2>
        <ol className="steps">
          <li>
            <span>
              <strong>Vous dites ce que vous organisez</strong> et sur quelle période.
            </span>
          </li>
          <li>
            <span>
              <strong>Vous envoyez le lien</strong> dans le groupe WhatsApp de la famille.
            </span>
          </li>
          <li>
            <span>
              <strong>Chacun coche ses jours libres.</strong> Pas de compte, rien à installer.
            </span>
          </li>
          <li>
            <span>
              <strong>Tribu entoure le meilleur jour</strong>, et propose d&apos;autres solutions si personne n&apos;est libre en même temps.
            </span>
          </li>
        </ol>
      </section>
    </main>
  );
}
