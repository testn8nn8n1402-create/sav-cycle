/** Illustration : une famille de personnages tout ronds, de toutes les tailles. */

interface Person {
  cx: number;
  top: number;
  w: number;
  body: string;
  skin: string;
  hair: string;
  style: "bun" | "short" | "long" | "pigtails" | "bald";
}

const PEOPLE: Person[] = [
  { cx: 52, top: 74, w: 48, body: "#E8846B", skin: "#F2C4A0", hair: "#D3CBC2", style: "bun" },
  { cx: 108, top: 56, w: 52, body: "#2F7D6D", skin: "#C68863", hair: "#3B2A20", style: "short" },
  { cx: 158, top: 92, w: 38, body: "#FFC845", skin: "#F2C4A0", hair: "#8A4B2A", style: "pigtails" },
  { cx: 206, top: 62, w: 48, body: "#D2577A", skin: "#8D5A3B", hair: "#2A1D17", style: "long" },
  { cx: 256, top: 76, w: 46, body: "#4F7FC0", skin: "#E7B48F", hair: "#BDB5AC", style: "bald" },
];

const GROUND = 128;

function Figure({ p }: { p: Person }) {
  const r = Math.round(p.w * 0.36);
  const cy = p.top - r + 6;
  const half = p.w / 2;
  const body = `M ${p.cx - half} ${GROUND} V ${p.top + half} A ${half} ${half} 0 0 1 ${p.cx + half} ${p.top + half} V ${GROUND} Z`;
  const cap = `M ${p.cx - r} ${cy} A ${r} ${r} 0 0 1 ${p.cx + r} ${cy} C ${p.cx + r * 0.55} ${cy - r * 0.5}, ${p.cx - r * 0.55} ${cy - r * 0.5}, ${p.cx - r} ${cy} Z`;
  return (
    <g>
      {p.style === "long" && <rect x={p.cx - r - 3} y={cy - r - 2} width={2 * r + 6} height={2 * r + 10} rx={r + 3} fill={p.hair} />}
      <path d={body} fill={p.body} />
      {p.style === "pigtails" && (
        <>
          <circle cx={p.cx - r - 2} cy={cy - 2} r={r * 0.42} fill={p.hair} />
          <circle cx={p.cx + r + 2} cy={cy - 2} r={r * 0.42} fill={p.hair} />
        </>
      )}
      {p.style === "bun" && <circle cx={p.cx} cy={cy - r - 1} r={r * 0.42} fill={p.hair} />}
      <circle cx={p.cx} cy={cy} r={r} fill={p.skin} />
      {p.style === "bald" ? (
        <>
          <path d={`M ${p.cx - r + 1} ${cy - 2} q -3 -6 2 -10`} stroke={p.hair} strokeWidth={4} strokeLinecap="round" fill="none" />
          <path d={`M ${p.cx + r - 1} ${cy - 2} q 3 -6 -2 -10`} stroke={p.hair} strokeWidth={4} strokeLinecap="round" fill="none" />
        </>
      ) : (
        <path d={cap} fill={p.hair} />
      )}
      <circle cx={p.cx - r * 0.36} cy={cy + 1} r={1.9} fill="#2A2420" />
      <circle cx={p.cx + r * 0.36} cy={cy + 1} r={1.9} fill="#2A2420" />
      <circle cx={p.cx - r * 0.58} cy={cy + r * 0.4} r={2.8} fill="#F07F68" opacity={0.45} />
      <circle cx={p.cx + r * 0.58} cy={cy + r * 0.4} r={2.8} fill="#F07F68" opacity={0.45} />
      <path
        d={`M ${p.cx - r * 0.3} ${cy + r * 0.35} Q ${p.cx} ${cy + r * 0.62} ${p.cx + r * 0.3} ${cy + r * 0.35}`}
        stroke="#2A2420"
        strokeWidth={1.7}
        strokeLinecap="round"
        fill="none"
      />
    </g>
  );
}

export function FamilyArt({ className = "family-art" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 308 132" role="img" aria-label="Une famille réunie">
      <ellipse cx={154} cy={GROUND} rx={140} ry={5} fill="#8A5A2B" opacity={0.1} />
      <path d="M158 22c-4-6-13-3-12 4 1 6 12 12 12 12s11-6 12-12c1-7-8-10-12-4z" fill="#E8584A" />
      <circle cx={40} cy={26} r={3} fill="#FFC845" />
      <circle cx={276} cy={34} r={4} fill="#FFC845" />
      <circle cx={226} cy={14} r={2.5} fill="#E8846B" />
      {PEOPLE.map((p) => (
        <Figure key={p.cx} p={p} />
      ))}
    </svg>
  );
}
