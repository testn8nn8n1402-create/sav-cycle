import { ParticipateForm } from "./ParticipateForm";

export const metadata = { title: "Participer au défi — Tribu" };

export default async function ParticipatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ParticipateForm id={id} />;
}
