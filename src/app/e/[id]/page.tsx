import { EventDashboard } from "./EventDashboard";

export const metadata = { title: "On se voit quand ? — Tribu" };

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EventDashboard id={id} />;
}
