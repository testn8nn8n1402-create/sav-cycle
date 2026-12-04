import Link from "next/link";

export default function Home() {
  return (
    <main className="container">
      <section className="hero">
        <span className="badge">Familles · Amis</span>
        <h1>Tout le monde a un agenda plein.<br />Tribu trouve le moment où on peut se voir.</h1>
        <p>
          Dites « on aimerait faire Noël », envoyez un lien dans le groupe WhatsApp, et Tribu croise les agendas
          (Google, Apple, Outlook… ou simplement des dates cochées) pour proposer la meilleure date, avec des plans B
          si rien ne colle.
        </p>
      </section>

      <div className="grid2">
        <Link href="/planifier" className="card feature-card highlight">
          <span className="emoji">🎄</span>
          <h2>On se voit quand ?</h2>
          <p className="muted">Le meilleur compromis pour Noël, un anniversaire, un repas de famille…</p>
          <ul>
            <li>Agendas Google en 1 clic, ou lien iCal Apple / Outlook</li>
            <li>Grand-parents sans agenda : on coche les dates à la main</li>
            <li>Classement des dates + « si Léa se libère, tout le monde est là »</li>
            <li>Plan B : faire la fête en deux fois pour voir tout le monde</li>
          </ul>
          <span className="btn">Organiser un événement →</span>
        </Link>

        <Link href="/defis" className="card feature-card">
          <span className="emoji">🎬</span>
          <h2>Défis à filmer</h2>
          <p className="muted">Yes Week, calendrier de l&apos;Avent humain, roulette de la famille…</p>
          <ul>
            <li>Les proches envoient leurs demandes via un lien</li>
            <li>L&apos;agenda de la semaine se remplit tout seul</li>
            <li>Chaque jour : accroche, plan de tournage, légende et hashtags</li>
            <li>Une image 9:16 « Jour 3/7 » à poser en ouverture de la vidéo</li>
          </ul>
          <span className="btn secondary">Lancer un défi →</span>
        </Link>
      </div>
    </main>
  );
}
