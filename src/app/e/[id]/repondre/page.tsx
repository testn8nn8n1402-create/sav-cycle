import { eventMeta } from "@/lib/share-meta";
import { RespondForm } from "./RespondForm";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return eventMeta(id, `/e/${id}/repondre`);
}

export default async function RespondPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RespondForm id={id} />;
}
