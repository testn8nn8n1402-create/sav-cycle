/**
 * Catalogue des concepts de défis à filmer.
 * Gabarits : {creator} {n} {total} {from} {request} {mission}
 */

export type ChallengeMode = "demandes" | "tirage";

export interface ChallengeFormat {
  id: string;
  emoji: string;
  name: string;
  tagline: string;
  /** La règle que le créateur s'engage à respecter (affichée partout) */
  rule: string;
  mode: ChallengeMode;
  defaultDays: number;
  minDays: number;
  maxDays: number;
  /** Combien de demandes par jour au maximum */
  maxPerDay: number;
  /** Le contenu reste caché au créateur jusqu'au jour J */
  secret: boolean;
  /** Libellés du formulaire envoyé aux proches */
  askTitle: string;
  askLabel: string;
  askPlaceholder: string;
  practicalLabel?: string;
  /** Message d'invitation (WhatsApp, story…) */
  invite: string;
  hooks: string[];
  shots: string[];
  caption: string;
  hashtags: string[];
  teaserHook: string;
  finaleHook: string;
  /** Pour le mode tirage : missions tirées au sort */
  missions?: string[];
  colors: [string, string];
  /** Concept original (pas une simple tendance existante) */
  original: boolean;
  why: string;
}

export const FORMATS: ChallengeFormat[] = [
  {
    id: "yes-week",
    emoji: "✅",
    name: "Yes Week",
    tagline: "7 jours où tu dois dire OUI à tout ce que tes proches te demandent.",
    rule: "Pendant {total} jours, {creator} n'a pas le droit de dire non (sauf à ce qui est dangereux, illégal ou ruineux).",
    mode: "demandes",
    defaultDays: 7,
    minDays: 3,
    maxDays: 14,
    maxPerDay: 2,
    secret: false,
    askTitle: "Qu'est-ce que {creator} doit accepter ?",
    askLabel: "Ta demande",
    askPlaceholder: "Ex : venir au karaoké avec moi et chanter du Céline Dion",
    invite:
      "🚨 Je lance ma Yes Week ! Pendant {total} jours je dois dire OUI à tout. Réserve ton créneau et envoie ta demande (même la plus folle) 👉 {link}",
    hooks: [
      "Jour {n}/{total} de ma Yes Week : {from} m'a demandé « {request} » 😳",
      "Je n'ai PAS le droit de dire non. Jour {n}.",
      "POV : t'as promis de dire oui à tout pendant {total} jours et {from} en profite",
    ],
    shots: [
      "0-2 s · Face caméra avec l'image « Jour {n}/{total} » en fond",
      "2-5 s · Tu lis la demande de {from} à voix haute, réaction honnête",
      "5-20 s · 3 ou 4 plans rapides de toi en train de le faire",
      "20-25 s · Le moment le plus gênant ou le plus drôle, au ralenti",
      "Fin · Note de la journée sur 10 + « demain c'est encore pire » pour faire revenir",
    ],
    caption: "Yes Week · jour {n}/{total} 🙃 {from} m'a demandé « {request} » et je n'avais pas le droit de refuser. Tu veux m'envoyer la prochaine demande ?",
    hashtags: ["#yesweek", "#jedisouiatout", "#defi", "#famille", "#potes", "#challenge"],
    teaserHook: "À partir de demain, je dis OUI à tout pendant {total} jours. Envoyez vos demandes 😬",
    finaleHook: "{total} jours à dire oui à tout. Voilà ce que j'ai appris (et ce que je ne referai jamais).",
    colors: ["#5b3cc4", "#ff6b5a"],
    original: false,
    why: "Ton propre concept : la règle tient en une phrase, chaque jour est un épisode, et les proches participent.",
  },
  {
    id: "avent-humain",
    emoji: "🎁",
    name: "Le calendrier de l'Avent humain",
    tagline: "Chaque jour, un proche différent te prépare une surprise. Tu ne sais jamais laquelle.",
    rule: "Chaque jour, {creator} ouvre une « case » : un proche lui a préparé une surprise qu'il ou elle découvre en direct.",
    mode: "demandes",
    defaultDays: 24,
    minDays: 5,
    maxDays: 31,
    maxPerDay: 1,
    secret: true,
    askTitle: "Réserve ta case dans le calendrier de {creator}",
    askLabel: "Ta surprise (gardée secrète jusqu'au jour J)",
    askPlaceholder: "Ex : je l'emmène patiner puis chocolat chaud chez moi",
    practicalLabel: "Infos pratiques visibles tout de suite (heure, tenue…)",
    invite:
      "🎁 Je fais un calendrier de l'Avent… avec des humains ! Chaque jour, quelqu'un me prépare une surprise. Réserve ta case (je ne verrai rien avant le jour J) 👉 {link}",
    hooks: [
      "Case n°{n} de mon calendrier de l'Avent humain 🎁 Aujourd'hui c'est {from} qui s'occupe de moi",
      "{total} proches, {total} surprises, zéro indice. Case {n}…",
      "Je n'ai aucune idée de ce que {from} m'a préparé.",
    ],
    shots: [
      "0-2 s · Image « Case {n} » + toi devant la porte / le lieu de rendez-vous",
      "2-6 s · {from} révèle la surprise (filme ta vraie réaction)",
      "6-20 s · Le meilleur de la surprise en plans courts",
      "20-25 s · Petit mot de {from} face caméra",
      "Fin · Image de la case de demain floutée : « qui demain ? »",
    ],
    caption: "Calendrier de l'Avent humain · case {n}/{total} 🎁 Merci {from} ! Qui veut la case de demain ?",
    hashtags: ["#calendrierdelavent", "#avent", "#surprise", "#famille", "#amis", "#noel"],
    teaserHook: "Cette année mon calendrier de l'Avent, c'est {total} personnes que j'aime. Je ne sais rien de ce qui m'attend.",
    finaleHook: "{total} jours, {total} surprises : le récap de mon calendrier de l'Avent humain 🥹",
    colors: ["#b91c1c", "#f59e0b"],
    original: true,
    why: "Le suspense quotidien fait revenir l'audience, et chaque proche devient co-auteur d'un épisode.",
  },
  {
    id: "enfants-aux-commandes",
    emoji: "🧒",
    name: "Les enfants aux commandes",
    tagline: "Pendant une semaine, ce sont les enfants (ou les ados) qui décident du programme des parents.",
    rule: "Pendant {total} jours, les enfants décident et {creator} exécute.",
    mode: "demandes",
    defaultDays: 7,
    minDays: 2,
    maxDays: 10,
    maxPerDay: 3,
    secret: false,
    askTitle: "Qu'est-ce que {creator} doit faire ?",
    askLabel: "L'ordre du jour",
    askPlaceholder: "Ex : petit-déj de crêpes à 7h puis on va à l'école en pyjama",
    invite: "🧒 Cette semaine ce sont les enfants qui décident de mon programme. Envoie l'idée de ton enfant 👉 {link}",
    hooks: [
      "Jour {n} : mes enfants décident de TOUT. Aujourd'hui : « {request} »",
      "J'ai laissé {from} organiser ma journée. Grosse erreur ?",
      "Parent obéissant, jour {n}/{total} 😅",
    ],
    shots: [
      "0-2 s · L'enfant lit l'ordre du jour face caméra",
      "2-15 s · Toi qui exécutes, plans rapides",
      "15-22 s · Interview de l'enfant : « tu es content·e ? »",
      "Fin · Note donnée par l'enfant",
    ],
    caption: "Les enfants aux commandes · jour {n}/{total} : « {request} » (idée de {from}). Vous auriez osé ?",
    hashtags: ["#parents", "#famille", "#enfants", "#defi", "#viedeparents"],
    teaserHook: "Pendant {total} jours, ce sont mes enfants qui décident. Je regrette déjà.",
    finaleHook: "Le bilan après {total} jours sous le règne des enfants 👑",
    colors: ["#0ea5e9", "#22c55e"],
    original: true,
    why: "Format familial ultra partageable : les enfants sont les stars, les parents se reconnaissent.",
  },
  {
    id: "roulette-tribu",
    emoji: "🎰",
    name: "La roulette de la tribu",
    tagline: "Chaque jour, une roue tire au sort un proche et une mission à faire avec lui ou elle.",
    rule: "Chaque jour, {creator} fait tourner la roue devant la caméra et doit faire la mission avec la personne tirée.",
    mode: "tirage",
    defaultDays: 7,
    minDays: 3,
    maxDays: 21,
    maxPerDay: 1,
    secret: false,
    askTitle: "Entre dans la roue de {creator}",
    askLabel: "Une idée de mission à faire ensemble (optionnel)",
    askPlaceholder: "Ex : refaire notre photo de vacances de 2012",
    invite: "🎰 Je lance la roulette de la tribu : chaque jour, la roue choisit avec qui je passe du temps. Inscris-toi dans la roue 👉 {link}",
    hooks: [
      "Qui va tomber aujourd'hui ? 🎰 Jour {n}/{total}",
      "La roue a parlé : aujourd'hui je dois {mission} avec {from}",
      "J'ai laissé une roue choisir qui je vois cette semaine.",
    ],
    shots: [
      "0-3 s · Filme l'écran pendant que la roue tourne (suspense !)",
      "3-5 s · Réaction quand le nom tombe",
      "5-8 s · Appel ou message à {from} pour annoncer la mission",
      "8-25 s · La mission en plans courts",
      "Fin · « Qui demain ? » + la roue qui recommence",
    ],
    caption: "Roulette de la tribu · jour {n}/{total} 🎰 La roue a choisi {from} : mission « {mission} ». Tu veux entrer dans la roue ?",
    hashtags: ["#roulette", "#famille", "#amis", "#defi", "#challenge"],
    teaserHook: "Pendant {total} jours, une roue choisit avec qui je passe ma journée.",
    finaleHook: "{total} tirages, {total} missions : le récap de la roulette 🎰",
    missions: [
      "cuisiner son plat préféré",
      "apprendre une danse TikTok",
      "refaire une vieille photo de famille",
      "faire un échange de vêtements pendant 1 h",
      "se poser 10 questions qu'on ne s'est jamais posées",
      "visiter son quartier d'enfance",
      "préparer un petit-déjeuner surprise",
      "relever un défi sportif",
      "tourner une fausse pub pour un objet de sa maison",
      "jouer à un jeu de société (le perdant a un gage)",
      "s'écrire une lettre et la lire à voix haute",
      "chanter un duo au karaoké",
    ],
    colors: ["#9333ea", "#ec4899"],
    original: true,
    why: "Le tirage filmé crée un suspense de 3 secondes parfait pour l'accroche, et le format se renouvelle tout seul.",
  },
  {
    id: "grand-retour",
    emoji: "🫂",
    name: "Le grand retour",
    tagline: "7 jours pour revoir 7 personnes perdues de vue.",
    rule: "Pendant {total} jours, {creator} revoit chaque jour quelqu'un qu'il ou elle n'avait pas vu depuis longtemps.",
    mode: "demandes",
    defaultDays: 7,
    minDays: 3,
    maxDays: 14,
    maxPerDay: 1,
    secret: false,
    askTitle: "Ça fait trop longtemps ! Réserve tes retrouvailles avec {creator}",
    askLabel: "Notre souvenir commun / ce qu'on pourrait faire",
    askPlaceholder: "Ex : on refait la balade du camp de vacances de 2015",
    invite: "🫂 Cette semaine je revois les gens que j'ai perdus de vue. Si on ne s'est pas vus depuis trop longtemps, réserve ton jour 👉 {link}",
    hooks: [
      "Jour {n}/{total} : je revois {from}, ça faisait des années 🥹",
      "On ne s'était pas vus depuis… Le grand retour, épisode {n}",
      "J'ai décidé de revoir tous ceux que j'ai perdus de vue.",
    ],
    shots: [
      "0-3 s · Vieille photo de vous deux en plein écran",
      "3-6 s · Les retrouvailles (filme l'arrivée, pas de mise en scène)",
      "6-20 s · « {request} » en plans courts",
      "20-25 s · Vous deux face caméra : « depuis quand on ne s'était pas vus ? »",
      "Fin · Nouvelle photo, même pose que l'ancienne",
    ],
    caption: "Le grand retour · jour {n}/{total} : {from} 🥹 « {request} ». Qui devrais-tu revoir, toi ?",
    hashtags: ["#retrouvailles", "#amitie", "#famille", "#souvenirs", "#emotion"],
    teaserHook: "Cette semaine, je revois {total} personnes que j'ai perdues de vue.",
    finaleHook: "{total} retrouvailles en {total} jours. Appelez les gens que vous aimez.",
    colors: ["#0f766e", "#f97316"],
    original: true,
    why: "L'émotion des retrouvailles (avant/après photo) est l'un des formats les plus partagés.",
  },
  {
    id: "mission-mamie",
    emoji: "👵",
    name: "Mission Mamie",
    tagline: "Les grands-parents donnent une mission par jour : recette, savoir d'antan, histoire de famille.",
    rule: "Pendant {total} jours, {creator} exécute la mission donnée par ses grands-parents (ou les anciens de la famille).",
    mode: "demandes",
    defaultDays: 7,
    minDays: 3,
    maxDays: 14,
    maxPerDay: 1,
    secret: false,
    askTitle: "Donnez une mission à {creator}",
    askLabel: "La mission",
    askPlaceholder: "Ex : apprendre à faire ma tarte aux pommes sans recette écrite",
    invite: "👵 Mamie, Papi, tatas et tontons : donnez-moi une mission par jour (recette, savoir-faire, histoire de famille) 👉 {link}",
    hooks: [
      "Mamie m'a donné une mission : « {request} » 👵 Jour {n}",
      "J'ai obéi à mes grands-parents pendant {total} jours. Jour {n}.",
      "Ce que {from} m'a appris aujourd'hui, aucun tuto ne l'explique.",
    ],
    shots: [
      "0-3 s · {from} annonce la mission face caméra",
      "3-18 s · Toi qui essaies (et rates un peu)",
      "18-25 s · Le verdict de {from}",
      "Fin · Le conseil du jour écrit à l'écran",
    ],
    caption: "Mission Mamie · jour {n}/{total} 👵 {from} m'a demandé « {request} ». Verdict en fin de vidéo !",
    hashtags: ["#mamie", "#grandsparents", "#famille", "#transmission", "#recette"],
    teaserHook: "Pendant {total} jours, ce sont mes grands-parents qui me donnent des missions.",
    finaleHook: "{total} jours de missions de Mamie : tout ce que j'ai appris.",
    colors: ["#be185d", "#a855f7"],
    original: true,
    why: "Le contenu intergénérationnel touche toutes les tranches d'âge et donne envie d'appeler ses grands-parents.",
  },
  {
    id: "echange-agenda",
    emoji: "🔁",
    name: "L'échange d'agenda",
    tagline: "Deux amis échangent leurs plannings pendant 48 h : boulot, sport, sorties… tout.",
    rule: "Pendant {total} jours, {creator} vit le programme de quelqu'un d'autre.",
    mode: "demandes",
    defaultDays: 2,
    minDays: 1,
    maxDays: 7,
    maxPerDay: 6,
    secret: false,
    askTitle: "Mets ton agenda dans celui de {creator}",
    askLabel: "Une activité de ton planning",
    askPlaceholder: "Ex : 7h · séance de CrossFit · 12h · déjeuner avec mes collègues",
    invite: "🔁 On échange nos agendas pendant {total} jours ! Mets ton programme ici, je le vivrai à ta place 👉 {link}",
    hooks: [
      "J'ai échangé mon agenda avec {from}. Au programme : « {request} »",
      "Je vis la vie de {from} pendant {total} jours. Jour {n}.",
      "Le planning de {from} est-il pire que le mien ?",
    ],
    shots: [
      "0-3 s · Les deux agendas côte à côte (capture de l'app)",
      "3-20 s · Toi dans le programme de {from}",
      "20-25 s · Appel à {from} : « comment tu tiens ce rythme ?! »",
      "Fin · Score : quelle vie est la plus dure ?",
    ],
    caption: "Échange d'agenda · jour {n}/{total} 🔁 Je vis le programme de {from} : « {request} ». Avec qui tu échangerais ?",
    hashtags: ["#echangedevie", "#defi", "#amis", "#routine", "#challenge"],
    teaserHook: "Demain j'échange mon agenda avec quelqu'un pendant {total} jours.",
    finaleHook: "Bilan de l'échange d'agenda : je garde ma vie (ou pas).",
    colors: ["#1d4ed8", "#14b8a6"],
    original: true,
    why: "Le contraste entre deux vies crée naturellement de l'humour et des duos de créateurs.",
  },
];

export function getFormat(id: string): ChallengeFormat | undefined {
  return FORMATS.find((f) => f.id === id);
}
