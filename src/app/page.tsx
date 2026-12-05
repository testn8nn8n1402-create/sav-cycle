import Link from "next/link";
import { FamilyArt } from "@/components/FamilyArt";
import { RecentList } from "@/components/RecentList";

export default function Home() {
  return (
    <main className="container narrow">
      <section className="home-hero">
        <h1>Se voir plus souvent, en famille.</h1>
        <p>Tribu trouve le jour où tout le monde est libre, et donne des idées simples à faire ensemble.</p>
        <FamilyArt />
      </section>

      <div className="choices">
        <Link href="/planifier" className="big-choice">
          <span className="big-emoji" aria-hidden>
            📅
          </span>
          <span className="big-text">
            <strong>Trouver un jour pour se voir</strong>
            <span>Noël, un anniversaire, un repas… Tribu choisit le jour qui va au plus de monde.</span>
          </span>
          <span className="chev" aria-hidden>
            ›
          </span>
        </Link>
        <Link href="/defis" className="big-choice">
          <span className="big-emoji green" aria-hidden>
            🎲
          </span>
          <span className="big-text">
            <strong>Des défis à faire en famille</strong>
            <span>Un petit défi par jour, 70 idées toutes simples à cocher ensemble.</span>
          </span>
          <span className="chev" aria-hidden>
            ›
          </span>
        </Link>
      </div>

      <RecentList />

      <section className="card stack">
        <h2>Comment ça marche ?</h2>
        <ol className="steps">
          <li>
            <span>
              <strong>Vous créez l&apos;événement</strong> en une minute.
            </span>
          </li>
          <li>
            <span>
              <strong>Vous envoyez le lien</strong> dans le groupe WhatsApp de la famille.
            </span>
          </li>
          <li>
            <span>
              <strong>Chacun touche « Oui » ou « Non »</strong> pour chaque jour. Pas de compte, pas d&apos;application à installer.
            </span>
          </li>
          <li>
            <span>
              <strong>Tribu affiche le meilleur jour</strong>, et d&apos;autres solutions si personne n&apos;est libre en même temps.
            </span>
          </li>
        </ol>
      </section>
    </main>
  );
}
