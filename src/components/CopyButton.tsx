"use client";

import { useState } from "react";

export function CopyButton({ text, label = "Copier", className = "small secondary" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          window.prompt("Copiez ce texte :", text);
        }
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
    >
      {done ? "✓ Copié" : label}
    </button>
  );
}
