import { IcsError } from "../src/lib/calendar/ics";

/** Dans la démo, aucune requête réseau : l'import par lien est désactivé. */
export function normalizeCalendarUrl(raw: string): URL {
  try {
    return new URL(raw.trim().replace(/^webcals?:\/\//i, "https://"));
  } catch {
    throw new IcsError("Ce lien n'est pas valide.");
  }
}

export async function fetchIcs(): Promise<string> {
  throw new IcsError(
    "Dans cette démo, l'import par lien est désactivé (pas d'accès à Internet). Il marche dans la vraie app. Ici, importe un fichier .ics ou coche tes jours.",
  );
}
