import type { Metadata } from "next";
import { formatWindow } from "./dates";
import { getBoard } from "./famille/service";
import { getEvent } from "./planner/service";

/** Ce que WhatsApp affiche au-dessus du lien : titre, une phrase, et l'image du calendrier. */
function card(title: string, description: string, image: string, url: string): Metadata {
  return {
    title: `${title} — Tribu`,
    description,
    openGraph: { title, description, url, siteName: "Tribu", locale: "fr_FR", type: "website", images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export async function eventMeta(id: string, path: string): Promise<Metadata> {
  try {
    const e = await getEvent(id);
    const s = e.settings;
    const description = e.chosenStartDate
      ? "C'est décidé ! Ouvrez le lien pour ajouter la date à votre agenda."
      : `${e.organizerName} cherche le jour où tout le monde peut venir, ${formatWindow(s.windowStart, s.windowEnd)}. Cochez vos jours libres, ça prend une minute.`;
    return card(s.title, description, `/og/e/${id}`, path);
  } catch {
    return { title: "On se voit quand ? — Tribu" };
  }
}

export async function boardMeta(id: string): Promise<Metadata> {
  try {
    const b = await getBoard(id);
    return card(
      b.familyName,
      "Un petit défi par jour, à faire ensemble. On coche ce qu'on a fait et on garde la série.",
      `/og/f/${id}`,
      `/f/${id}`,
    );
  } catch {
    return { title: "Défis en famille — Tribu" };
  }
}
