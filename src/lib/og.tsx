import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { addDays, eachDay, formatMonthYear, holidayName, weekday } from "./dates";

/**
 * Images d'aperçu des liens (la carte que WhatsApp affiche au-dessus du message).
 * Même idée que l'app : une page de calendrier, le bon jour entouré au feutre rouge.
 */

const INK = "#17181c";
const RED = "#d9302c";
const GREEN = "#18864b";
const PAPER = "#f4f4f1";
const MUTED = "#686a71";

let fonts: Promise<{ name: string; data: Buffer; weight: 500 | 700; style: "normal" }[]> | null = null;

function loadFonts() {
  fonts ??= Promise.all([
    readFile(join(process.cwd(), "assets/fonts/FamiljenGrotesk-Medium.ttf")),
    readFile(join(process.cwd(), "assets/fonts/FamiljenGrotesk-Bold.ttf")),
  ]).then(([medium, bold]) => [
    { name: "Familjen", data: medium, weight: 500 as const, style: "normal" as const },
    { name: "Familjen", data: bold, weight: 700 as const, style: "normal" as const },
  ]);
  return fonts;
}

function Brand() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <svg width="52" height="52" viewBox="0 0 30 30">
        <rect x="3" y="5" width="24" height="22" rx="5" fill="#fff" stroke={INK} strokeWidth="2.2" />
        <path d="M3.5 11h23M10 2.5v5M20 2.5v5" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M12 15.4c3.4-1.6 8.2-.6 8.6 2.6.4 3-3.6 4.6-6.8 4-3.4-.6-4.4-3.4-2.4-5.4 1-1 2.6-1.4 4.2-1.4" fill="none" stroke={RED} strokeWidth="2" strokeLinecap="round" />
      </svg>
      <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: -1.5 }}>tribu</div>
    </div>
  );
}

interface CalendarPicture {
  start: string;
  end: string;
  /** Jour entouré */
  circled: string | null;
  /** Jours libres (verts) */
  green?: string[];
}

/** Une page de calendrier : les semaines de la période, au plus 5. */
function Calendar({ start, end, circled, green = [] }: CalendarPicture) {
  const first = addDays(start, -((weekday(start) + 6) % 7));
  const weeks = Math.min(5, Math.ceil((eachDay(first, end).length) / 7));
  const days = eachDay(first, addDays(first, weeks * 7 - 1));
  const cell = 62;
  return (
    <div style={{ display: "flex", flexDirection: "column", padding: 26, background: "#fff", borderRadius: 26, border: `3px solid ${INK}` }}>
      <div style={{ display: "flex", fontSize: 30, fontWeight: 700, marginBottom: 14, textTransform: "capitalize" }}>{formatMonthYear(start)}</div>
      <div style={{ display: "flex", flexWrap: "wrap", width: cell * 7 + 6 * 6, gap: 6 }}>
        {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
          <div key={i} style={{ display: "flex", width: cell, justifyContent: "center", fontSize: 22, color: i === 6 ? RED : MUTED }}>
            {d}
          </div>
        ))}
        {days.map((d) => {
          const inside = d >= start && d <= end;
          const isGreen = inside && green.includes(d);
          const red = weekday(d) === 0 || holidayName(d) !== null;
          return (
            <div
              key={d}
              style={{
                display: "flex",
                position: "relative",
                width: cell,
                height: cell,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 12,
                fontSize: 28,
                fontWeight: 700,
                background: isGreen ? GREEN : inside ? "#fff" : "transparent",
                border: inside ? `2px solid ${isGreen ? GREEN : "#e6e6e1"}` : "2px solid transparent",
                color: isGreen ? "#fff" : !inside ? "#c4c6ca" : red ? RED : INK,
              }}
            >
              {String(Number(d.slice(8)))}
              {d === circled && (
                <div
                  style={{
                    position: "absolute",
                    left: -12,
                    top: -10,
                    width: cell + 24,
                    height: cell + 20,
                    borderRadius: 999,
                    border: `6px solid ${RED}`,
                    transform: "rotate(-8deg)",
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface Card {
  title: string;
  line: string;
  /** Ce qu'on demande à la personne qui reçoit le lien */
  action: string;
  picture: React.ReactNode;
}

export async function renderCard({ title, line, action, picture }: Card): Promise<ImageResponse> {
  const size = title.length > 34 ? 60 : title.length > 22 ? 70 : 80;
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: PAPER, color: INK, fontFamily: "Familjen", padding: 56, gap: 48 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "space-between" }}>
          <Brand />
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "flex", fontSize: size, fontWeight: 700, lineHeight: 1.02, letterSpacing: -2.5 }}>{title}</div>
            <div style={{ display: "flex", fontSize: 34, fontWeight: 500, lineHeight: 1.25, color: "#3d3f46" }}>{line}</div>
          </div>
          <div style={{ display: "flex" }}>
            <div style={{ display: "flex", padding: "14px 26px", borderRadius: 14, background: INK, color: "#fff", fontSize: 30, fontWeight: 700 }}>{action}</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center" }}>{picture}</div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: await loadFonts(),
      headers: { "Cache-Control": "public, max-age=600, s-maxage=600" },
    },
  );
}

export function calendarPicture(p: CalendarPicture) {
  return <Calendar {...p} />;
}

/** Le tableau d'autocollants des défis : un rang par thème, une case par défi. */
export function stickerPicture(rows: { color: string; done: number }[]) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, padding: 30, background: "#fff", borderRadius: 26, border: `3px solid ${INK}` }}>
      {rows.slice(0, 7).map((r, i) => (
        <div key={i} style={{ display: "flex", gap: 8 }}>
          <div style={{ display: "flex", width: 10, height: 38, marginRight: 6, borderRadius: 5, background: r.color }} />
          {Array.from({ length: 10 }, (_, j) => (
            <div key={j} style={{ display: "flex", width: 38, height: 38, borderRadius: 8, background: j < r.done ? r.color : PAPER }} />
          ))}
        </div>
      ))}
    </div>
  );
}
