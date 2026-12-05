import { FamilyBoard } from "./FamilyBoard";

export const metadata = { title: "Nos défis en famille — Tribu" };

export default async function FamilyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FamilyBoard id={id} />;
}
