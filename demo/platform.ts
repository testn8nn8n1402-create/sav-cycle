import { pathname, query, replaceQuery } from "./router";

/** Version "démo" du module src/lib/platform.ts. */
export const platform = {
  isDemo: true,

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
