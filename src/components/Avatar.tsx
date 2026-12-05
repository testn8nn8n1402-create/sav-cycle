/** Petit rond coloré avec les initiales : on reconnaît chacun d'un coup d'œil. */

const PALETTE = [
  { bg: "#FBE3E1", fg: "#9C1F1B" },
  { bg: "#E2F1E7", fg: "#105C33" },
  { bg: "#E3EBF7", fg: "#1D4E8F" },
  { bg: "#FCEFD2", fg: "#6E4300" },
  { bg: "#F4E3F0", fg: "#7E2867" },
  { bg: "#ECECE8", fg: "#3D3F46" },
];

const SKIP = new Set(["et", "&", "de", "du", "des", "la", "le", "les", "l'"]);

function firstLetter(word: string): string {
  return (Array.from(word)[0] ?? "").toUpperCase();
}

export function initials(name: string): string {
  const words = name
    .trim()
    .split(/[\s-]+/)
    .filter((w) => w && !SKIP.has(w.toLowerCase()));
  if (words.length === 0) return "?";
  if (words.length === 1) return firstLetter(words[0]);
  return firstLetter(words[0]) + firstLetter(words[1]);
}

function colorOf(name: string) {
  let h = 0;
  for (const ch of name.trim().toLowerCase()) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const c = colorOf(name);
  return (
    <span className={`avatar ${size}`} style={{ background: c.bg, color: c.fg }} aria-hidden>
      {initials(name)}
    </span>
  );
}

/** Plusieurs avatars qui se chevauchent, avec « +3 » au-delà de `max`. */
export function AvatarStack({ names, max = 5 }: { names: string[]; max?: number }) {
  const shown = names.slice(0, max);
  const rest = names.length - shown.length;
  return (
    <span className="avatar-stack" aria-hidden>
      {shown.map((n) => (
        <Avatar key={n} name={n} size="sm" />
      ))}
      {rest > 0 && <span className="avatar sm more">+{rest}</span>}
    </span>
  );
}
