import { getPack } from "@/lib/famille/challenges";
import { buildBoardView, getBoard } from "@/lib/famille/service";
import { renderCard, stickerPicture } from "@/lib/og";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let title = "Défis en famille";
  let rows: { color: string; done: number }[] = [];
  try {
    const board = await getBoard(id);
    const view = await buildBoardView(board, null);
    title = board.familyName;
    rows = board.packIds.map((pid) => {
      const p = getPack(pid);
      return { color: p?.color ?? "#17181c", done: p ? p.challenges.filter((c) => view.completions[c.id]).length : 0 };
    });
  } catch {
    /* carnet introuvable : image générique */
  }
  if (rows.length === 0) rows = [{ color: "#D9483B", done: 3 }, { color: "#2F7D6D", done: 5 }, { color: "#2F6FB0", done: 1 }];
  return renderCard({
    title,
    line: "Un petit défi par jour, à faire ensemble. On coche ce qu'on a fait et on garde la série.",
    action: "Rejoindre le carnet",
    picture: stickerPicture(rows),
  });
}
