import type { ChallengeFormat } from "./formats";

export interface KitInput {
  creator: string;
  n: number;
  total: number;
  from?: string | null;
  request?: string | null;
  mission?: string | null;
  link?: string;
}

export interface TikTokKit {
  label: string;
  hooks: string[];
  overlay: string[];
  shots: string[];
  caption: string;
  hashtags: string[];
}

export function fill(template: string, v: KitInput): string {
  const map: Record<string, string> = {
    creator: v.creator,
    n: String(v.n),
    total: String(v.total),
    from: v.from || "un proche",
    request: v.request || "surprise 🤫",
    mission: v.mission || "une mission surprise",
    link: v.link ?? "",
  };
  return template.replace(/\{(\w+)\}/g, (_, key: string) => map[key] ?? `{${key}}`);
}

function trimTo(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/** Kit vidéo d'une journée : accroches, texte à l'écran, plan de tournage, légende, hashtags. */
export function buildDayKit(format: ChallengeFormat, v: KitInput): TikTokKit {
  const safe: KitInput = { ...v, request: v.request ? trimTo(v.request, 120) : v.request };
  const hooks = format.hooks
    .filter((h) => (h.includes("{mission}") ? Boolean(v.mission) : true))
    .filter((h) => (h.includes("{request}") ? Boolean(v.request) : true))
    .map((h) => fill(h, safe));
  const dayWord = format.id === "avent-humain" ? "CASE" : "JOUR";
  return {
    label: `${dayWord} ${v.n}/${v.total}`,
    hooks,
    overlay: [
      `${dayWord} ${v.n}/${v.total}`,
      v.request ? `« ${trimTo(v.request, 80)} »` : v.mission ? `Mission : ${v.mission}` : "Surprise 🤫",
      v.from ? `Demande de ${v.from}` : "",
      "Note du jour : …/10",
    ].filter(Boolean),
    shots: format.shots.map((s) => fill(s, safe)),
    caption: trimTo(fill(format.caption, safe), 300),
    hashtags: format.hashtags,
  };
}

/** Épisode 0 (annonce) : sert aussi à récolter les demandes en commentaire. */
export function buildTeaserKit(format: ChallengeFormat, v: KitInput): TikTokKit {
  return {
    label: "ÉPISODE 0 · L'ANNONCE",
    hooks: [fill(format.teaserHook, v), `Nouveau défi : ${format.name} ${format.emoji}`],
    overlay: [format.name.toUpperCase(), fill(format.rule, v), "Envoie ta demande : lien en bio"],
    shots: [
      "0-2 s · Face caméra, l'accroche en texte",
      "2-8 s · Explique la règle en une phrase",
      "8-12 s · Montre l'agenda vide de l'app : « remplissez-le »",
      "Fin · « Rendez-vous demain pour le jour 1 »",
    ],
    caption: `${fill(format.teaserHook, v)} Mettez le lien en bio pour m'envoyer vos demandes 👀`,
    hashtags: format.hashtags,
  };
}

/** Grand final : récap de tous les jours. */
export function buildFinaleKit(format: ChallengeFormat, v: KitInput, highlights: string[]): TikTokKit {
  return {
    label: "LE RÉCAP",
    hooks: [fill(format.finaleHook, v), `J'ai tenu ${v.total} jours. Voilà le récap.`],
    overlay: [`${format.name.toUpperCase()} · LE RÉCAP`, ...highlights.slice(0, 5).map((h, i) => `${i + 1}. ${trimTo(h, 60)}`)],
    shots: [
      "0-2 s · Accroche + montage ultra rapide des meilleurs moments",
      `2-20 s · 1 plan par jour (${v.total} plans), avec le chiffre du jour à l'écran`,
      "20-28 s · Le classement des meilleurs moments",
      "Fin · « Je refais ça ? Avec quel défi ? » pour lancer la saison 2",
    ],
    caption: `${fill(format.finaleHook, v)} Merci à tous ceux qui ont joué le jeu ❤️`,
    hashtags: format.hashtags,
  };
}
