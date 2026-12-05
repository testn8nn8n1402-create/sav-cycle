import { eventMeta } from "@/lib/share-meta";
import { EventDashboard } from "./EventDashboard";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return eventMeta(id, `/e/${id}`);
}

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EventDashboard id={id} />;
}
