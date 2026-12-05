"use client";

import { whatsappUrl } from "@/lib/messages";
import { platform } from "@/lib/platform";
import { ChatIcon } from "./Icon";

/** Ouvre WhatsApp avec le message déjà écrit ; on choisit ensuite la personne ou le groupe. */
export function WhatsAppButton({ text, children, className = "btn whatsapp" }: { text: string; children: React.ReactNode; className?: string }) {
  return (
    <a
      className={className}
      href={whatsappUrl(text)}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => {
        if (platform.previewShare) {
          e.preventDefault();
          platform.previewShare(text);
        }
      }}
    >
      <ChatIcon />
      {children}
    </a>
  );
}
