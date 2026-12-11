# ESQUIVE : la bataille de boules de neige contre ton chat

**Le concept en une phrase :** chaque commentaire de ton LIVE devient une boule de neige qui porte le pseudo de son auteur et vise ta tête. Toi, tu esquives pour de vrai, en bougeant la tête devant ta webcam : le jeu suit ton visage.

- Une manche dure 60 secondes et tu as 5 vies.
- Si tu survis, ta série augmente et la manche suivante va plus vite.
- Si tu te fais ensevelir, le spectateur qui a mis le dernier coup s'affiche en grand : « Coup de grâce : @pseudo ».
- Entre deux manches, l'écran montre le classement des lanceurs pendant 8 secondes.

## Pourquoi ce format peut devenir addictif

| Mécanique | Effet sur le public |
|---|---|
| 1 commentaire = 1 boule avec ton pseudo, visible environ 2 s plus tard | Jouer ne coûte rien et ça répond tout de suite. C'est la boucle de base. |
| Classement, « coup de grâce » en plein écran | Le spectateur veut voir son nom en géant. |
| Le chat contre l'hôte, avec un record de série à battre | Tout le monde joue contre toi : « cette fois on l'a ». |
| Manches de 60 s et classement de 8 s | Le rythme donne envie d'en faire « encore une ». |
| Likes = bouclier de l'hôte | Ceux qui ne commentent pas ont un rôle gratuit, celui de te défendre. |
| Ton corps est la manette | Esquives au ralenti, fous rires, KO à 1 s de la fin : ça fait des clips naturels pour la page Pour toi. |
| Thème neige | Ça tombe en pleine saison (décembre à février). Le thème peut changer ensuite. |

**Ce qui le distingue des formats déjà saturés** (batailles de pays, jeux de boîtes ou de chiffres, courses, tir à la corde, guerres de royaumes, roues, quiz) : dans ces formats, l'hôte commente ou s'absente, et le jeu tourne sans lui. Ici, **c'est l'hôte qui joue, avec sa propre tête**. Le jeu ne peut pas tourner sans lui. Les mods de « crowd control », où les cadeaux font apparaître des zombies dans un jeu vidéo, existent déjà. Mais ils reposent sur un jeu tiers, avec sa musique et ses droits. ESQUIVE est 100 % original : ta caméra, des graphismes dessinés par le code et des sons synthétisés.

Je n'ai trouvé aucun LIVE ni aucun outil qui transforme les commentaires en projectiles qu'on esquive avec la tête. Je ne peux pas garantir que personne ne l'a jamais fait (ça ne se prouve pas), mais ce n'est pas un des formats saturés.

## Pourquoi TikTok ne devrait pas poser de problème

Chaque règle de TikTok LIVE est traitée dans le jeu lui-même :

| Règle TikTok | Ce que fait ESQUIVE |
|---|---|
| Les contenus passifs, répétitifs ou **sans hôte** ne sont pas monétisables | Le jeu a besoin de ton visage. Sans visage détecté pendant 8 s, il **se met en pause tout seul** (« L'hôte n'est plus devant la caméra ») et repart à ton retour. Il ne peut pas tourner en boucle sans toi. |
| **Jeux d'argent et activités qui y ressemblent** interdits, y compris sans argent (boîtes mystère, casinos sociaux) | Aucun hasard lié aux cadeaux, aucun lot, aucune roue. Chaque cadeau a un effet **fixe et affiché à l'écran**. |
| **Gift baiting** interdit (forcer ou manipuler pour obtenir des cadeaux) | Tout le jeu est jouable gratuitement (commentaires, likes, abonnements, partages). L'écran ne demande jamais de cadeau. Voir les phrases à éviter plus bas. |
| **Contenu non original** non recommandé | Ta caméra, des dessins faits par le code et des sons synthétisés. Aucune musique, aucun jeu tiers. N'ajoute pas de musique sous droits en fond. |
| Le contenu affiché reste sous ta responsabilité | Le texte des commentaires n'est **jamais affiché**, seulement les pseudos. Ils sont nettoyés et filtrés par une liste de mots interdits (à compléter dans `public/js/config.js`), et tu peux masquer tous les noms. |
| Sécurité physique | Tu restes assis. Pencher la tête ou te baisser suffit. Rien n'est lancé pour de vrai : ne fais pas de version « vraies boules de neige ». |

**Ce que je ne peux pas garantir :** TikTok applique ses règles au cas par cas et ne publie pas la liste complète de ce qui déclenche une restriction. La lecture du chat passe par **TikTok-Live-Connector**, une bibliothèque **non officielle** (TikTok n'a pas d'API publique pour les LIVE). Elle lit seulement ce que voit n'importe quel spectateur, sans te connecter à ton compte. Je n'ai trouvé aucune règle qui l'interdise, mais elle peut cesser de fonctionner après une mise à jour de TikTok : il faudra alors faire `npm update`.

## Les effets (affichés en continu dans le LIVE)

| Action du spectateur | Effet |
|---|---|
| Commentaire (n'importe lequel) | Une boule de neige avec son pseudo. Un même spectateur peut en lancer une toutes les 1,5 s. |
| Like | Remplit le **bouclier** de l'hôte (400 likes = 6 s d'invincibilité). |
| Abonnement | Boule dorée |
| Partage | Rafale de 3 boules |
| Cadeau de 1 pièce et plus | Boule glacée, très rapide |
| Cadeau de 10 pièces et plus | Boule géante, 2 dégâts |
| Cadeau de 100 pièces et plus | Avalanche : un mur de neige avec une seule brèche |
| Cadeau de 500 pièces et plus | Blizzard : 6 s de tempête |

Tout se règle dans `public/js/config.js` : durée, vies, vitesse, seuils et noms des effets.

## Installation (PC + TikTok LIVE Studio)

Il faut un ordinateur, une webcam, Chrome, et l'accès au LIVE depuis un ordinateur (TikTok LIVE Studio ou une clé de stream ; les conditions d'accès dépendent de ton compte).

1. Installe **Node.js 22 ou plus récent** (nodejs.org).
2. Dans ce dossier :
   ```bash
   npm install
   npm start -- --user ton_pseudo_tiktok
   ```
   Le serveur attend que tu sois en LIVE et se connecte tout seul. Si tu lances le LIVE après, il réessaie toutes les 30 s.
3. Ouvre **http://localhost:8787** dans Chrome, clique « Démarrer avec la webcam » et autorise la caméra.
   Astuce pour une fenêtre propre au format vertical : `chrome --app=http://localhost:8787 --window-size=608,1080`
4. Dans **TikTok LIVE Studio** : ajoute une source **« Capture de fenêtre »** sur la fenêtre Chrome, au format vertical.
   **N'ajoute pas ta webcam dans LIVE Studio** : c'est le navigateur qui l'utilise et qui la montre déjà. Ajoute seulement ton micro.
5. Appuie sur **H** pour ouvrir le panneau de l'hôte. Vérifie que les deux pastilles sont vertes, envoie quelques événements de test, puis referme le panneau avec H.
6. Lance le LIVE : la première manche démarre dès que ton visage est détecté.

**Tu utilises TikFinity ?** Dans le panneau, choisis la source « TikFinity » : le jeu écoute alors `ws://localhost:21213`. Je n'ai pas pu vérifier ce branchement sur un vrai LIVE ; préfère le serveur intégré.

**Réglages caméra :** lumière de face, webcam à hauteur des yeux, 60 à 80 cm de distance. Règle le zoom et la position verticale dans le panneau pour que ta tête soit au centre, avec de la place sur les côtés.

### Raccourcis

`Espace` démarrer / pause · `N` manche suivante · `M` son · `H` panneau · `D` afficher la zone de touche · `F` plein écran · `Maj+R` remettre le classement à zéro

### Tester sans LIVE

- `npm start`, puis ouvrir `http://localhost:8787/?source=sim` : un public simulé commente.
- Clique « Jouer à la souris » pour tester sans webcam.
- `npm test` lance les tests automatiques (règles du jeu et lecture des événements TikTok).

## Le déroulé d'un LIVE qui marche

**Les 3 premières secondes (l'accroche) :** « Chaque commentaire, c'est une boule de neige sur ma tête. Je vous parie que vous ne m'aurez pas. »

**Pendant les manches :** réagis à voix haute aux boules qui arrivent (« Lila, t'as cru ? »), exagère tes esquives et tes KO. Ce sont ces moments qui font les clips.

**Entre les manches (8 s) :** lis le top 3, chambre l'auteur du coup de grâce, relance le défi : « record ×4, personne ne m'a eu en moins de 30 s ».

**Pour les nouveaux venus, toutes les 2 ou 3 minutes :** « Tu viens d'arriver ? Écris n'importe quoi, ta boule part. »

**Phrases à éviter** (gift baiting) :
- « Envoyez des cadeaux »
- « Si j'ai X cadeaux, je fais… »
- Pression affective ou besoin d'argent

Ce qui est permis : remercier les gens par leur nom et expliquer les effets, qui sont de toute façon affichés à l'écran.

**Diffusion hors LIVE :** enregistre tes LIVE et découpe 3 à 5 clips par jour (esquive au ralenti, KO à 1 s de la fin, blizzard). Publie-les avant tes LIVE avec une légende du type « Ton commentaire devient une boule de neige. Viens me toucher ce soir à 21 h. » C'est par ces clips que la plupart des gens découvriront ton LIVE.

**Indicateurs à suivre :**
- commentaires par minute
- part des spectateurs qui commentent
- durée moyenne de visionnage
- abonnés gagnés par LIVE

## Ce qui a été vérifié, et ce qui ne l'a pas été

- ✅ Les règles du jeu (touche, esquive, KO, série, bouclier, effets des cadeaux, pause en cas d'absence) et la lecture des formats d'événements de TikTok-Live-Connector v1 et v2 : 14 tests automatiques.
- ✅ Le jeu complet dans Chrome, en mode souris avec un public simulé, et les événements transmis du serveur au jeu.
- ✅ Le chargement du détecteur de visage avec une caméra factice.
- ❌ **Pas testé sur un vrai LIVE TikTok, ni avec un vrai visage.** L'environnement où ce jeu a été construit ne peut pas joindre TikTok et n'a pas de webcam. Fais un essai de 5 minutes en LIVE privé ou à faible audience avant le vrai lancement.
- ❌ Personne ne peut garantir qu'un format deviendra viral. Ce jeu met de ton côté les mécaniques qui marchent : participation gratuite et immédiate, ton nom à l'écran, défi collectif, manches courtes et clips faciles.

## Sources

- [TikTok : LIVE Monetization Guidelines](https://www.tiktok.com/live/creators/en-US/rules_and_guidance/live_monetization_guidelines) : contenus sans hôte ou passifs, gift baiting.
- [TikTok : Community Guidelines, fonctionnalités et comptes](https://www.tiktok.com/community-guidelines/en/accounts-features) et [archive des versions (Open Terms Archive)](https://github.com/OpenTermsArchive/contrib-versions/blob/main/TikTok/Community%20Guidelines.md) : jeux d'argent et activités qui y ressemblent, contenu non original.
- [TikTok Newsroom : nouvelles règles de monétisation des LIVE](https://newsroom.tiktok.com/tiktoklive)
- [TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector) : bibliothèque non officielle de lecture des LIVE.
- Panorama des formats existants : [tiklivegames.io](https://tiklivegames.io/articles/tiktok-live-games-2026), [scrollplay.live](https://scrollplay.live/guides/tiktok-live-game-ideas), [tikxander.com](https://www.tikxander.com/en/guides/best-interactive-games-for-tiktok-live), [tiktokstats.com (crowd control)](https://tiktokstats.com/articles/crowd-control-revolution-how-viewers-are-playing-games-tiktok-live).
