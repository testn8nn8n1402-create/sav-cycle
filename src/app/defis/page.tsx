import { ChallengeCatalog } from "./ChallengeCatalog";

export const metadata = { title: "Défis à filmer — Tribu" };

export default function DefisPage() {
  return (
    <main className="container">
      <section className="hero" style={{ paddingTop: "1rem" }}>
        <span className="badge">Pour TikTok, Reels, Shorts</span>
        <h1>🎬 Des défis à filmer avec ta famille et tes potes</h1>
        <p>
          Choisis un concept, envoie le lien : tes proches remplissent ton agenda, et chaque jour l&apos;app te donne l&apos;accroche, le plan de
          tournage, la légende et l&apos;image d&apos;ouverture de ta vidéo.
        </p>
      </section>
      <ChallengeCatalog />
    </main>
  );
}
