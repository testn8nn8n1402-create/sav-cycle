import Link from "next/link";
import { AvatarStack } from "@/components/Avatar";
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

      <div className="fridge" aria-label="Exemple : le repas de Noël">
        <span className="magnet left" aria-hidden />
        <span className="magnet right" aria-hidden />
        <div className="paper">
          <div className="showcase-head">
            <strong>Repas de Noël</strong>
            <AvatarStack names={["Mamie", "Papi", "Léa", "Hugo", "Tonton Marc", "Inès", "Sam"]} max={4} />
          </div>
          <MonthCalendar start="2026-12-19" end="2026-12-30" day={sampleDay} />
        </div>
        <p className="postit">
          Samedi 26
          <small>les 7 peuvent venir</small>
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
          <span className="tile-icon green" aria-hidden>
            <Icon name="dice" size={26} />
          </span>
          <span className="feature-text">
            <strong>Des défis à faire en famille</strong>
            <span>Un petit défi par jour, 70 idées toutes simples à cocher ensemble.</span>
          </span>
          <span className="go" aria-hidden>
            <Icon name="chevron" size={18} />
          </span>
        </Link>
        <Link href="/grands-defis" className="feature">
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
