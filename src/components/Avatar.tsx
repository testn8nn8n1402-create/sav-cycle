/** Petit rond coloré avec les initiales : on reconnaît chacun d'un coup d'œil. */

const PALETTE = [
  { bg: "#FDE2D6", fg: "#9A3412" },
  { bg: "#DCF0E4", fg: "#1E6B41" },
  { bg: "#E1ECF8", fg: "#1F5591" },
  { bg: "#FFF0C2", fg: "#7A4F00" },
  { bg: "#F8E0EC", fg: "#9B2F68" },
  { bg: "#E9E3F7", fg: "#5B3FA0" },
  { bg: "#DDF1EE", fg: "#1F6459" },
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
