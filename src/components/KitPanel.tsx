"use client";

import { CopyButton } from "./CopyButton";
import { StoryCard, type StoryCardProps } from "./StoryCard";
import type { TikTokKit } from "@/lib/defis/kit";

export function KitPanel({ kit, card }: { kit: TikTokKit; card: StoryCardProps }) {
  const captionWithTags = `${kit.caption}\n\n${kit.hashtags.join(" ")}`;
  return (
    <div className="kit">
      <StoryCard {...card} />
      <div className="stack" style={{ gap: "0.8rem", flex: "1 1 260px", minWidth: 0 }}>
        <div>
          <h3>🎣 Accroche (les 2 premières secondes)</h3>
          {kit.hooks.map((h) => (
            <div key={h} className="kit-line">
              <span>{h}</span>
              <CopyButton text={h} label="Copier" className="small ghost" />
            </div>
          ))}
        </div>
        <div>
          <h3>🔤 Texte à l&apos;écran</h3>
          <div className="row">
            {kit.overlay.map((o) => (
              <span key={o} className="chip">
                {o}
              </span>
            ))}
          </div>
        </div>
        <div>
          <h3>🎬 Plan de tournage</h3>
          <ol className="shots">
            {kit.shots.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </div>
        <div>
          <h3>✍️ Légende + hashtags</h3>
          <div className="kit-line">
            <span style={{ whiteSpace: "pre-wrap" }}>{captionWithTags}</span>
            <CopyButton text={captionWithTags} label="Copier" className="small ghost" />
          </div>
        </div>
      </div>
    </div>
  );
}
