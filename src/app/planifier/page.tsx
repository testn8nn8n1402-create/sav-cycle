import { CreateEventForm } from "./CreateEventForm";

export const metadata = { title: "Trouver un jour — Tribu" };

export default function PlanifierPage() {
  return (
    <main className="container narrow" style={{ paddingTop: 12 }}>
      <CreateEventForm />
    </main>
  );
}
