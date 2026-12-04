import { CreateEventForm } from "./CreateEventForm";

export const metadata = { title: "Organiser un événement — Tribu" };

export default function PlanifierPage() {
  return (
    <main className="container narrow">
      <section className="hero" style={{ paddingTop: "1rem" }}>
        <h1>🎄 On se voit quand ?</h1>
        <p>Décrivez l&apos;événement, partagez le lien, Tribu s&apos;occupe de trouver le meilleur compromis.</p>
      </section>
      <CreateEventForm />
    </main>
  );
}
