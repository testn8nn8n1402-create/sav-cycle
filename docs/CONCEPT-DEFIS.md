# Tribu Défis : l'app qui transforme tes proches en co-scénaristes de tes vidéos

## Le constat (ta Yes Week)

La Yes Week marche parce qu'elle a les 4 ingrédients d'un bon format court :

1. **Une règle en une phrase** (« je dois dire oui à tout pendant 7 jours »), comprise en 2 secondes.
2. **Une série** : chaque jour est un épisode, et l'audience revient voir la suite.
3. **Des proches qui participent** : ce sont eux qui écrivent le scénario, et ils partagent la vidéo où ils apparaissent.
4. **Un support visuel** : l'agenda de la semaine, qu'on montre à l'écran.

Aujourd'hui, tout ça se bricole à la main : messages WhatsApp, notes, agenda papier, montage. **Aucune app n'organise ce
type de défi de bout en bout** (dans une recherche rapide, je n'en ai pas trouvé ; les apps existantes comme Howbout ou
WYD sont des calendriers sociaux, pas des générateurs de défis).

## Le produit

> Choisis un défi → envoie le lien → tes proches remplissent ton agenda → chaque jour, l'app te donne ta vidéo clé en main.

| Étape | Ce que fait l'app |
|---|---|
| Choisir | Catalogue de concepts testés, chacun avec sa règle, sa durée et son mode (demandes, surprises cachées, tirage au sort) |
| Recruter | Lien + message WhatsApp/story prêt à envoyer, page « envoie ta demande » sans inscription |
| Planifier | Répartition automatique des demandes sur les jours, réserve, déplacement en un geste |
| Tourner | Pour chaque jour : 3 accroches, texte à l'écran, plan de tournage seconde par seconde, légende et hashtags |
| Publier | Image 9:16 « Jour 3/7 » à poser en ouverture, kit « Épisode 0 » (annonce) et kit « Récap » |

Tout cela est **déjà codé dans ce dépôt** (module `/defis`).

## Les concepts du catalogue

| Concept | Règle | Pourquoi ça peut marcher |
|---|---|---|
| ✅ **Yes Week** (le tien) | 7 jours à dire oui à tout (sauf au dangereux) | Format éprouvé, les proches deviennent les auteurs |
| 🎁 **Le calendrier de l'Avent humain** | Chaque jour, un proche différent te prépare une surprise, **cachée jusqu'au jour J** | Suspense quotidien, 24 épisodes, saisonnier (décembre) |
| 🧒 **Les enfants aux commandes** | Les enfants décident du programme des parents pendant une semaine | Les enfants sont les stars, les parents se reconnaissent |
| 🎰 **La roulette de la tribu** | Une roue (filmée) tire au sort un proche et une mission | 3 secondes de suspense parfaites pour l'accroche |
| 🫂 **Le grand retour** | 7 jours pour revoir 7 personnes perdues de vue | Émotion, photos avant/après, très partagé |
| 👵 **Mission Mamie** | Les grands-parents donnent une mission par jour (recette, savoir d'antan…) | Intergénérationnel : touche tous les âges |
| 🔁 **L'échange d'agenda** | 2 amis échangent leurs plannings pendant 48 h | Humour du contraste, duos de créateurs |

### Idées pour la suite (pas encore codées)

- **Le Jury** : chaque soir, les abonnés votent pour la mission du lendemain (page de vote liée en bio). C'est la mécanique
  la plus virale, car elle fait commenter et revenir.
- **Love Week** (Saint-Valentin) : le ou la partenaire et les amis du couple remplissent l'agenda.
- **Famille contre famille** : deux familles font le même défi, et l'app affiche un score commun.
- **Le défi d'équipe** (B2B) : la roulette pour les équipes en entreprise (team building).

## Pourquoi c'est viral par construction

```
Vidéo jour N ──► « envoie ta demande, lien en bio » ──► nouvelles demandes (engagement)
      │                                                        │
      └── image 9:16 « fait avec Tribu » ──► « c'est quoi cette app ? » ──► nouveaux créateurs
```

- Chaque participant est **dans** la vidéo, donc il la partage.
- L'épisode 0 recrute les participants, et le récap relance une « saison 2 » avec un autre concept.
- Les concepts saisonniers (Avent, Saint-Valentin, vacances, rentrée) donnent un pic de lancement tous les 2 mois.

## Modèle économique

| Offre | Prix indicatif | Contenu |
|---|---|---|
| **Gratuit** | 0 € | 1 défi actif, tous les kits de base, filigrane « fait avec Tribu » sur l'image 9:16 |
| **Créateur** | 4,99 €/mois ou 29 €/an | Défis illimités, accroches générées par IA selon les vraies demandes, modèles CapCut, sans filigrane, stats |
| **Packs saisonniers** | 1,99 € | Nouveaux concepts thématiques avec visuels exclusifs |
| **Partenariats** | Commission | Lieux (karaokés, escape games, restaurants) qui offrent une réduction aux participants d'un défi |
| **Défis sponsorisés** | Sur devis | Une marque crée son concept (« la Yes Week de [marque] ») avec ses propres kits |

Synergie avec « On se voit quand ? » : même public (familles, groupes d'amis), même mécanique de lien partagé.
Un défi comme « Le grand retour » peut directement utiliser le moteur de recherche de date pour caler chaque retrouvaille.

## Plan de lancement (30 jours)

1. **Semaine 1** : tourner sa propre « Yes Week saison 2 » avec l'app, en montrant l'app à l'écran dans chaque épisode.
2. **Semaine 2** : lancer le calendrier de l'Avent humain avec 3 ou 4 créateurs familles et amis (micro-influenceurs).
3. **Semaine 3** : publier en PWA (installable sur téléphone) et collecter les retours, puis ajouter le vote (« Le Jury »).
4. **Semaine 4** : ouvrir l'offre Créateur et démarcher 5 lieux partenaires locaux.

**Indicateurs à suivre** : nombre de défis créés, nombre moyen de participants par défi (objectif : 6 ou plus), part des
participants qui créent ensuite leur propre défi, et vues des vidéos portant le filigrane.

## Risques et garde-fous (déjà en partie dans l'app)

- **Sécurité** : la règle de la Yes Week exclut le dangereux, l'illégal et le ruineux. C'est affiché aux proches, et le
  créateur peut supprimer une demande. À ajouter : un bouton « signaler » et un filtre de mots.
- **Droit à l'image** : le formulaire prévient les participants qu'ils peuvent apparaître dans une vidéo et qu'ils
  peuvent refuser d'être filmés.
- **Mineurs** (« Les enfants aux commandes ») : le compte est celui du parent. Conseiller de ne pas montrer le visage des
  enfants et de ne jamais afficher l'école ou l'adresse.
- **Noms** : « Tribu » et les noms de concepts sont provisoires. Il faut vérifier les marques déposées avant le lancement.
