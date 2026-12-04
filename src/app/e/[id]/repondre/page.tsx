import { RespondForm } from "./RespondForm";

export const metadata = { title: "Mes disponibilités — Tribu" };

export default async function RespondPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RespondForm id={id} />;
}
