"use client";

/**
 * Tout ce qui dépend du navigateur hôte passe par ici (adresse, confirmation, téléchargement).
 * La démo autonome (dossier demo/) remplace ce module par sa propre version.
 */
export const platform = {
  isDemo: false,

  /** La démo montre un aperçu du message au lieu d'ouvrir WhatsApp. */
  previewShare: null as ((text: string) => void) | null,

  /** Paramètres de l'adresse courante (?admin=…, ?pour=…) */
  search(): URLSearchParams {
    return new URLSearchParams(window.location.search);
  },

  /** Remplace les paramètres de l'adresse sans recharger la page. */
  replaceSearch(params: URLSearchParams) {
    const qs = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (qs ? `?${qs}` : "") + window.location.hash);
  },

  /** Origine utilisée pour fabriquer les liens à partager. */
  origin(): string {
    return window.location.origin;
  },

  confirm(message: string): boolean {
    return window.confirm(message);
  },

  /** Redirige vers une autre adresse (connexion Google). */
  redirect(url: string) {
    window.location.href = url;
  },

  saveBlob(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },

  /** Lien de téléchargement .ics (null si indisponible). */
  icsHref(eventId: string, date: string): string | null {
    return `/api/events/${eventId}/ics?date=${date}`;
  },
};
