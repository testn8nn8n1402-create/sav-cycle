/** Catalogue des défis en famille : des paquets de 10 défis simples, sans écran ni caméra obligatoires. */

export interface FamilyChallenge {
  id: string;
  packId: string;
  emoji: string;
  title: string;
  how: string;
  time: string;
}

export interface Pack {
  id: string;
  emoji: string;
  name: string;
  tagline: string;
  /** Couleur du thème (bordures, barre de progression) et sa version très claire (fonds). */
  color: string;
  soft: string;
  challenges: FamilyChallenge[];
}

const COLORS: Record<string, [color: string, soft: string]> = {
  noel: ["#D9483B", "#FDE7E3"],
  anciens: ["#B5651D", "#FCEBD9"],
  "sans-ecrans": ["#2F7D6D", "#DFF2EC"],
  "a-distance": ["#2F6FB0", "#E1ECF8"],
  "fous-rires": ["#D99A00", "#FFF3CC"],
  coeur: ["#C2457A", "#FBE3EE"],
  dehors: ["#4C8C2B", "#E6F3DA"],
};

type Raw = [emoji: string, title: string, how: string, time: string];

function pack(id: string, emoji: string, name: string, tagline: string, raw: Raw[]): Pack {
  const [color, soft] = COLORS[id] ?? ["#C8462B", "#FDE9E1"];
  return {
    id,
    emoji,
    name,
    tagline,
    color,
    soft,
    challenges: raw.map(([e, title, how, time], i) => ({ id: `${id}-${i + 1}`, packId: id, emoji: e, title, how, time })),
  };
}

export const PACKS: Pack[] = [
  pack("noel", "🎄", "Noël en famille", "Pour profiter des fêtes autrement", [
    ["🍪", "Les biscuits de Noël", "Faire une fournée de biscuits ensemble. Chacun décore les siens.", "1 h"],
    ["💌", "La carte faite main", "Écrire une carte à la main pour quelqu'un qui vit seul, et la lui donner.", "20 min"],
    ["🎶", "La chorale du salon", "Chanter un chant de Noël tous ensemble, même faux !", "5 min"],
    ["✨", "Le tour des illuminations", "Aller voir les lumières de Noël en ville, avec un chocolat chaud.", "1 h"],
    ["🎁", "Le cadeau à 5 €", "Chacun tire un nom au hasard et lui offre un cadeau à 5 € maximum.", "1 semaine"],
    ["🎄", "Le sapin des souvenirs", "Chacun accroche au sapin une étiquette avec son meilleur souvenir de l'année.", "15 min"],
    ["📸", "La photo de l'année", "Faire LA photo de famille de l'année, tout le monde dessus.", "10 min"],
    ["🧦", "Le pull moche", "Tout le monde vient avec le pull de Noël le plus moche possible.", "1 soirée"],
    ["🍲", "La recette de famille", "Cuisiner une recette de famille avec la personne qui la connaît par cœur.", "2 h"],
    ["🤝", "Le geste solidaire", "Donner des jouets, des vêtements ou un repas à une association.", "1 h"],
  ]),
  pack("anciens", "👵", "Avec les grands-parents", "Pour passer du vrai temps avec nos anciens", [
    ["📖", "Raconte-moi tes 20 ans", "Poser 3 questions à un grand-parent sur sa jeunesse, et vraiment écouter.", "30 min"],
    ["🖼️", "Le vieil album photo", "Regarder un vieil album ensemble et demander qui est sur chaque photo.", "45 min"],
    ["🃏", "Leur jeu préféré", "Jouer au jeu préféré des grands-parents : belote, scrabble, petits chevaux…", "1 h"],
    ["🍰", "Le gâteau d'autrefois", "Faire le gâteau de leur enfance, en suivant leurs indications.", "1 h 30"],
    ["🎵", "Leur chanson", "Écouter la chanson de leur jeunesse et danser dessus.", "10 min"],
    ["📱", "Le cours de téléphone", "Les petits-enfants montrent une astuce de téléphone aux grands-parents.", "20 min"],
    ["🌷", "Le coup de main", "Aider une heure pour le jardin, le ménage ou les courses.", "1 h"],
    ["🌳", "L'arbre de la famille", "Dessiner ensemble l'arbre de la famille sur une grande feuille.", "1 h"],
    ["🗺️", "La balade souvenir", "Aller voir un lieu important de leur vie : école, ancienne maison…", "2 h"],
    ["📞", "L'appel pour rien", "Appeler un grand-parent juste pour prendre des nouvelles.", "15 min"],
  ]),
  pack("sans-ecrans", "📵", "Sans écrans", "Pour se retrouver vraiment, téléphones rangés", [
    ["🍽️", "Le repas sans téléphone", "Tous les téléphones dans une boîte pendant tout le repas.", "1 repas"],
    ["🎲", "La soirée jeux", "Une soirée entière de jeux de société.", "1 soirée"],
    ["🏕️", "La cabane du salon", "Construire une cabane avec des couvertures et y prendre le goûter.", "1 h"],
    ["📚", "La lecture à voix haute", "Chacun lit une page d'un livre aux autres.", "20 min"],
    ["🧩", "Le grand puzzle", "Commencer un puzzle ensemble et le laisser sur la table jusqu'à la fin.", "plusieurs jours"],
    ["🎨", "Les portraits", "Chacun dessine le portrait d'un autre. Les autres devinent qui c'est.", "30 min"],
    ["🌙", "La nuit des étoiles", "Sortir regarder les étoiles et trouver la Grande Ourse.", "30 min"],
    ["🎭", "Les mimes", "Faire deviner des films ou des métiers en mimant, sans parler.", "30 min"],
    ["🧺", "Le pique-nique", "Un pique-nique, même dans le salon s'il pleut.", "1 repas"],
    ["⏰", "L'heure sans écran", "Une heure sans aucun écran pour toute la maison.", "1 h"],
  ]),
  pack("a-distance", "📞", "Même de loin", "Quand la famille habite loin", [
    ["📹", "L'apéro en visio", "Un apéro en appel vidéo avec ceux qui habitent loin.", "45 min"],
    ["✉️", "La vraie lettre", "Envoyer une lettre par la poste à un proche.", "20 min"],
    ["📷", "La photo du jour", "Chacun envoie une photo de sa journée dans le groupe de la famille.", "1 jour"],
    ["🍳", "Même recette, même jour", "Cuisiner la même recette chacun chez soi et comparer les photos.", "1 h"],
    ["🎧", "La playlist de la famille", "Chacun ajoute sa chanson préférée à une liste commune.", "10 min"],
    ["📦", "Le colis surprise", "Envoyer un petit colis à quelqu'un qui ne s'y attend pas.", "30 min"],
    ["🗓️", "Le prochain rendez-vous", "Choisir la date de la prochaine fois qu'on se voit tous.", "10 min"],
    ["🎤", "Le message vocal", "Envoyer un message vocal à quelqu'un pour lui dire ce qu'on aime chez lui.", "5 min"],
    ["📺", "Le film ensemble", "Regarder le même film au même moment et commenter par message.", "2 h"],
    ["🎂", "Aucun anniversaire oublié", "Noter les anniversaires de toute la famille dans un agenda commun.", "20 min"],
  ]),
  pack("fous-rires", "😂", "Fous rires", "Pour rire ensemble, petits et grands", [
    ["🔄", "Le monde à l'envers", "Les enfants préparent le repas, les parents mettent la table.", "1 repas"],
    ["👗", "L'échange d'habits", "Chacun s'habille avec les vêtements d'un autre.", "1 soirée"],
    ["🎤", "Le karaoké", "Chacun chante une chanson choisie par quelqu'un d'autre.", "1 soirée"],
    ["🤪", "Le concours de grimaces", "La pire grimace gagne. Le gagnant choisit le dessert.", "10 min"],
    ["🗣️", "Les imitations", "Imiter quelqu'un de la famille. Les autres devinent qui.", "20 min"],
    ["🧑‍🍳", "Le chef mystère", "Cuisiner un plat avec 3 ingrédients choisis par les autres.", "1 h"],
    ["🕵️", "Qui suis-je ?", "Un nom collé sur le front, on pose des questions pour deviner.", "30 min"],
    ["💃", "La danse de la famille", "Apprendre la même petite danse tous ensemble.", "30 min"],
    ["🙊", "Le mot interdit", "Une journée avec un mot interdit. Celui qui le dit a un gage.", "1 jour"],
    ["🏆", "Les jeux du salon", "Lancer de chaussettes, course à la cuillère… avec des médailles en carton.", "1 h"],
  ]),
  pack("coeur", "💛", "Se dire les choses", "Pour se dire ce qu'on ne se dit jamais", [
    ["💬", "Le compliment", "À table, chacun fait un vrai compliment à chaque personne.", "10 min"],
    ["🙏", "Le grand merci", "Remercier quelqu'un pour une chose qu'il fait sans qu'on la remarque.", "5 min"],
    ["📝", "Les mots cachés", "Cacher des petits mots gentils dans les poches ou les sacs.", "15 min"],
    ["🫙", "Le bocal à souvenirs", "Chacun écrit un souvenir heureux sur un papier. On les lit ensemble.", "30 min"],
    ["🤗", "Le câlin du matin", "Une journée où chacun dit bonjour avec un câlin.", "1 jour"],
    ["🌟", "Ma fierté", "Chacun raconte une chose dont il est fier cette année.", "20 min"],
    ["🎯", "Mon rêve", "Chacun partage un rêve. Les autres proposent une façon d'aider.", "30 min"],
    ["🕊️", "Le premier pas", "Appeler quelqu'un de la famille dont on s'est éloigné.", "15 min"],
    ["👂", "Trois mots", "Chacun dit en 3 mots ce qu'il aime chez la personne à sa droite.", "10 min"],
    ["💌", "La lettre pour dans un an", "Écrire une lettre à la famille, à ouvrir dans un an.", "30 min"],
  ]),
  pack("dehors", "🌳", "Dehors", "Pour prendre l'air ensemble", [
    ["🥾", "La grande balade", "Une balade d'au moins une heure, tous ensemble.", "1 h"],
    ["🚲", "La sortie à vélo", "Un tour à vélo, même petit.", "1 h"],
    ["🍂", "Le trésor de saison", "Ramasser feuilles, pommes de pin ou galets et en faire une déco.", "1 h"],
    ["🌅", "Le lever de soleil", "Se lever tôt pour voir le soleil se lever ensemble.", "1 h"],
    ["🧭", "La chasse au trésor", "Organiser une chasse au trésor dans le jardin ou au parc.", "1 h"],
    ["🌱", "Planter quelque chose", "Planter une graine, une fleur ou un arbre ensemble.", "30 min"],
    ["🏞️", "Le coin jamais vu", "Aller près de chez vous dans un endroit où personne n'est jamais allé.", "2 h"],
    ["⚽", "Le match de famille", "Foot, pétanque ou mölkky : les jeunes contre les anciens.", "1 h"],
    ["🧹", "Le grand ramassage", "Ramasser les déchets dans un coin de nature pendant 30 minutes.", "30 min"],
    ["📷", "Le rallye photo", "Une liste de 10 choses à trouver et photographier en balade.", "1 h"],
  ]),
];

const BY_ID = new Map(PACKS.flatMap((p) => p.challenges.map((c) => [c.id, c] as const)));

export function getFamilyChallenge(id: string): FamilyChallenge | null {
  return BY_ID.get(id) ?? null;
}

export function getPack(id: string): Pack | null {
  return PACKS.find((p) => p.id === id) ?? null;
}

export const ALL_PACK_IDS = PACKS.map((p) => p.id);
