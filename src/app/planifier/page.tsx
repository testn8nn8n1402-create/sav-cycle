import { CreateEventForm } from "./CreateEventForm";

export const metadata = { title: "Trouver un jour — Tribu" };

export default function PlanifierPage() {
  return (
    <main className="container narrow">
      <section className="hero simple">
        <h1>Trouver un jour pour se voir</h1>
        <p>3 petites questions, puis vous envoyez le lien à la famille.</p>
      </section>
      <CreateEventForm />
    </main>
  );
}
