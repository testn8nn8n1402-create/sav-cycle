import { pathname, query, replaceQuery } from "./router";

/** Version "démo" du module src/lib/platform.ts. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Mise en forme WhatsApp : *gras*, retours à la ligne, liens. */
function whatsappHtml(text: string): string {
  return escapeHtml(text)
    .replace(/\*([^*\n]+)\*/g, "<strong>$1</strong>")
    .replace(/(https?:\/\/\S+)/g, '<span class="wa-link">$1</span>')
    .replace(/\n/g, "<br>");
}

/**
 * Aperçu du message tel qu'il arrivera dans la conversation : la carte du lien (titre, phrase, image),
 * puis le texte. Dans la vraie app, le bouton ouvre directement WhatsApp avec ce message.
 */
function previewShare(text: string) {
  const lines = text.split("\n");
  const title = (lines[0] ?? "").replace(/^\S+\s/, "").replace(/\*/g, "");
  const line = (lines[1] ?? "").replace(/\*/g, "");
  const overlay = document.createElement("div");
  overlay.className = "demo-overlay";
  overlay.innerHTML = `
    <div class="demo-sheet" role="dialog" aria-modal="true" aria-label="Aperçu du message">
      <div class="demo-sheet-head"><strong>Aperçu du message</strong><span>dans la conversation de la famille</span></div>
      <div class="wa-chat">
        <div class="wa-bubble">
          <div class="wa-card">
            <div class="wa-card-img" aria-hidden="true">
              <svg viewBox="0 0 30 30" width="44" height="44"><rect x="3" y="5" width="24" height="22" rx="5" fill="#fff" stroke="#17181c" stroke-width="2.2"/><path d="M3.5 11h23M10 2.5v5M20 2.5v5" stroke="#17181c" stroke-width="2.2" stroke-linecap="round"/><path d="M12 15.4c3.4-1.6 8.2-.6 8.6 2.6.4 3-3.6 4.6-6.8 4-3.4-.6-4.4-3.4-2.4-5.4 1-1 2.6-1.4 4.2-1.4" fill="none" stroke="#d9302c" stroke-width="2" stroke-linecap="round"/></svg>
              <span>${escapeHtml(title)}</span>
            </div>
            <div class="wa-card-text"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(line)}</span><small>tribu.example</small></div>
          </div>
          <div class="wa-text">${whatsappHtml(text)}</div>
        </div>
      </div>
      <p class="demo-sheet-note">Dans l'app en ligne, ce bouton ouvre WhatsApp avec ce message déjà écrit : il n'y a plus qu'à choisir la conversation. Ici, c'est une démo : le lien ne marchera qu'une fois Tribu en ligne.</p>
      <div class="demo-sheet-actions">
        <button type="button" class="secondary" data-copy>Copier</button>
        <button type="button" data-close>Fermer</button>
      </div>
    </div>`;
  const close = () => overlay.remove();
  overlay.querySelector<HTMLButtonElement>("[data-close]")!.onclick = close;
  const copy = overlay.querySelector<HTMLButtonElement>("[data-copy]")!;
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = "Copié";
    } catch {
      copy.textContent = "Copie impossible ici";
    }
  };
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });
  document.body.append(overlay);
}

export const platform = {
  isDemo: true,

  previewShare: previewShare as ((text: string) => void) | null,

  search(): URLSearchParams {
    return new URLSearchParams(query());
  },

  replaceSearch(params: URLSearchParams) {
    replaceQuery(params.toString());
  },

  origin(): string {
    return "https://tribu.example";
  },

  confirm(): boolean {
    return true;
  },

  redirect() {
    /* pas de redirection dans la démo */
  },

  /** Les téléchargements sont bloqués dans la démo : on affiche l'image en grand. */
  saveBlob(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const overlay = document.createElement("div");
    overlay.className = "demo-overlay";
    const box = document.createElement("div");
    box.className = "demo-overlay-box";
    const img = document.createElement("img");
    img.src = url;
    img.alt = fileName;
    const hint = document.createElement("p");
    hint.textContent = "Sur téléphone : appui long sur l'image → Enregistrer. Sur ordinateur : clic droit → Enregistrer l'image.";
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "Fermer";
    close.onclick = () => {
      overlay.remove();
      URL.revokeObjectURL(url);
    };
    box.append(img, hint, close);
    overlay.append(box);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close.click();
    });
    document.body.append(overlay);
  },

  icsHref(): string | null {
    return null;
  },

  currentPath(): string {
    return pathname();
  },
};
