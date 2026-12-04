import { ChallengeDashboard } from "./ChallengeDashboard";

export const metadata = { title: "Mon défi — Tribu" };

export default async function ChallengePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChallengeDashboard id={id} />;
}
