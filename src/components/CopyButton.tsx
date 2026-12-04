"use client";

import { useState } from "react";

/** Copie via un champ caché (navigateurs ou cadres où l'API Clipboard est refusée). */
function legacyCopy(text: string): boolean {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.append(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (legacyCopy(text)) return true;
    try {
      window.prompt("Copiez ce texte :", text);
    } catch {
      /* fenêtre de saisie refusée */
    }
    return false;
  }
}

export function CopyButton({ text, label = "Copier", className = "small secondary" }: { text: string; label?: string; className?: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        setState((await copyText(text)) ? "done" : "failed");
        setTimeout(() => setState("idle"), 1800);
      }}
    >
      {state === "done" ? "✓ Copié" : state === "failed" ? "Sélectionnez le texte" : label}
    </button>
  );
}
