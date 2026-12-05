import Link from "next/link";
import { RecentList } from "@/components/RecentList";

export default function Home() {
  return (
    <main className="container narrow">
      <section className="hero simple">
        <h1>Se voir plus souvent, en famille.</h1>
        <p>Tribu trouve le jour où tout le monde est libre, et donne des idées simples à faire ensemble.</p>
      </section>

      <div className="stack" style={{ gap: 14 }}>
        <Link href="/planifier" className="big-choice">
          <span className="big-emoji" aria-hidden>📅</span>
          <span className="big-text">
            <strong>Trouver un jour pour se voir</strong>
            <span>Noël, un anniversaire, un repas… Chacun dit quand il est libre, Tribu choisit le meilleur jour.</span>
          </span>
          <span className="chev" aria-hidden>›</span>
        </Link>
        <Link href="/defis" className="big-choice">
          <span className="big-emoji" aria-hidden>🎲</span>
          <span className="big-text">
            <strong>Des défis à faire en famille</strong>
            <span>Un défi par jour, 70 idées toutes simples, et toute la famille coche ce qu&apos;elle a fait.</span>
          </span>
          <span className="chev" aria-hidden>›</span>
        </Link>
      </div>

      <RecentList />

      <section className="card stack how">
        <h2>Comment ça marche ?</h2>
        <ol className="steps">
          <li>
            <strong>Vous créez l&apos;événement</strong> en 1 minute.
          </li>
          <li>
            <strong>Vous envoyez le lien</strong> dans le groupe WhatsApp de la famille.
          </li>
          <li>
            <strong>Chacun touche « Oui » ou « Non »</strong> pour chaque jour. Pas besoin de compte ni d&apos;application.
          </li>
          <li>
            <strong>Tribu affiche le meilleur jour</strong>, et d&apos;autres solutions si personne n&apos;est libre en même temps.
          </li>
        </ol>
      </section>
    </main>
  );
}
