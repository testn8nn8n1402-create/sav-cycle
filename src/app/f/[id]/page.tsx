import { boardMeta } from "@/lib/share-meta";
import { FamilyBoard } from "./FamilyBoard";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return boardMeta(id);
}

export default async function FamilyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FamilyBoard id={id} />;
}
