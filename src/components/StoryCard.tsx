"use client";

import { useEffect, useRef } from "react";

export interface StoryCardProps {
  colors: [string, string];
  emoji: string;
  kicker: string;
  big: string;
  quote?: string | null;
  footer?: string | null;
  fileName: string;
}

const W = 1080;
const H = 1920;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function draw(canvas: HTMLCanvasElement, p: StoryCardProps) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, p.colors[0]);
  g.addColorStop(1, p.colors[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Bulles décoratives
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.beginPath();
  ctx.arc(W * 0.9, H * 0.12, 260, 0, Math.PI * 2);
  ctx.arc(W * 0.05, H * 0.85, 320, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  const font = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

  ctx.font = `160px ${font}`;
  ctx.fillText(p.emoji, W / 2, 420);

  ctx.font = `700 54px ${font}`;
  ctx.globalAlpha = 0.9;
  ctx.fillText(p.kicker.toUpperCase(), W / 2, 540);
  ctx.globalAlpha = 1;

  ctx.font = `900 190px ${font}`;
  const bigLines = wrap(ctx, p.big, W - 120);
  bigLines.slice(0, 2).forEach((l, i) => ctx.fillText(l, W / 2, 780 + i * 200));

  let y = 780 + Math.min(bigLines.length, 2) * 200 + 60;
  if (p.quote) {
    ctx.font = `700 68px ${font}`;
    const lines = wrap(ctx, p.quote, W - 180).slice(0, 6);
    const boxH = lines.length * 88 + 90;
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.beginPath();
    ctx.roundRect(70, y, W - 140, boxH, 48);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    lines.forEach((l, i) => ctx.fillText(l, W / 2, y + 100 + i * 88));
    y += boxH + 80;
  }
  if (p.footer) {
    ctx.font = `600 52px ${font}`;
    ctx.fillText(p.footer, W / 2, y + 20);
  }

  ctx.font = `600 38px ${font}`;
  ctx.globalAlpha = 0.75;
  ctx.fillText("fait avec Tribu", W / 2, H - 110);
  ctx.globalAlpha = 1;
}

/** Image verticale 1080×1920 à poser en ouverture de la vidéo (ou en story). */
export function StoryCard(props: StoryCardProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (ref.current) draw(ref.current, props);
  }, [props]);

  function download() {
    ref.current?.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = props.fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }, "image/png");
  }

  return (
    <div className="story">
      <canvas ref={ref} width={W} height={H} />
      <button type="button" className="small secondary" onClick={download}>
        ⬇️ Image 9:16
      </button>
    </div>
  );
}
