# Tribu

Deux outils pour les familles et les bandes d'amis, dans une seule app web (Next.js) :

1. **On se voit quand ?** : on dit « on aimerait faire Noël », on envoie un lien dans le groupe WhatsApp, et Tribu croise
   les agendas de chacun pour proposer **la meilleure date**, avec des **plans B** quand aucune date ne convient à tout le monde.
2. **Défis en famille** : un carnet partagé avec **70 défis simples** (7 thèmes de 10 : Noël, grands-parents, sans écrans,
   même de loin, fous rires, se dire les choses, dehors). Chaque jour, **le défi du jour** (le même pour toute la famille),
   on coche qui l'a fait, on garde la **série de jours**, on propose des défis aux autres. Les grands défis sur plusieurs
   jours (Yes Week, calendrier de l'Avent humain, roulette) restent disponibles, avec des idées de vidéo seulement si on
   coche « Je veux filmer ».

L'interface vise les grands-parents autant que les ados : une question par écran, un calendrier où l'on touche seulement
les jours où l'on est libre (un jour non coché compte comme « non »), des phrases simples, et les options avancées
(agenda Google, lien iCal, horaires) repliées. Le style est celui du frigo de la famille : le calendrier tenu par des
aimants sur une porte bleu ciel, dimanches et jours fériés en rouge, le meilleur jour entouré au feutre et noté sur un
post-it jaune. Texte de base en 18 px, rien sous 15 px, boutons de 52 px et plus, contrastes vérifiés (4,5:1 au moins).

Le concept business du module Défis est détaillé dans [`docs/CONCEPT-DEFIS.md`](docs/CONCEPT-DEFIS.md).

---

## Démarrer en local

```bash
npm install
npm run dev          # http://localhost:3000
npm test             # tests du moteur de dates, de l'import d'agendas et des défis
npm run build        # build de production
```

Pour vérifier que tous les liens marchent d'un téléphone à l'autre (organisateur, Mamie, un cousin : trois navigateurs
séparés) :

```bash
npm run build && APP_URL=http://localhost:3123 PORT=3123 npm start
BASE=http://localhost:3123 npm run verifier:liens   # dans un autre terminal
```

Node 20 ou plus. Sans aucune configuration, tout fonctionne : les données sont enregistrées dans `.data/`.

### Démo autonome (une seule page HTML)

```bash
npm run demo:build   # → demo/dist/tribu-demo.html
```

La démo embarque toute l'app (mêmes écrans, même moteur de dates, mêmes défis) dans un seul fichier HTML, sans serveur :
les appels `/api/*` sont servis dans le navigateur et les données restent dans le `localStorage`. Elle s'ouvre avec des
exemples pré-remplis (Noël, Yes Week, roulette, calendrier de l'Avent). Les liens de partage, la connexion Google et
l'import d'agenda par lien ne marchent que dans la vraie app en ligne. Les modules propres au navigateur sont isolés dans
`src/lib/platform.ts` (remplacé par `demo/platform.ts` au moment du build).

## 1. « On se voit quand ? » : comment ça marche

### Parcours

1. L'organisateur choisit un modèle (Noël, Nouvel An, repas de famille, anniversaire, week-end…), une
   période (« entre le 18 décembre et le 4 janvier »), le moment (journée, midi, soir, horaires précis), la durée (1 jour,
   un week-end…), des **dates idéales** (24 et 25 décembre) et des dates impossibles.
2. Il ajoute les invités (optionnel) et marque les **indispensables** (ex. les grands-parents).
3. Il envoie le lien (bouton WhatsApp). Chaque personne répond en 30 secondes, de l'une de ces façons (cumulables) :
   - **Google Agenda en 1 clic** (si la connexion Google est configurée, voir plus bas) ;
   - **lien d'agenda** : « adresse secrète iCal » Google, calendrier public iCloud (iPhone) ou lien ICS Outlook. Un tuto
     est intégré pour chacun ;
   - **fichier .ics** exporté ;
   - **à la main** : on touche les jours où l'on est libre sur un calendrier (raccourcis « Tout cocher », « Les
     week-ends »). Les jours non cochés comptent comme « non ». Idéal pour Mamie, ou quand l'organisateur remplit pour
     quelqu'un. Après un import d'agenda, les jours libres sont cochés d'office : il reste à vérifier et envoyer.
4. La page de résultats affiche en direct :
   - **le calendrier coloré** : plus un jour est vert, mieux il convient ; le meilleur est entouré. On touche un jour
     pour voir qui vient ;
   - **la meilleure date** avec qui vient, qui a une contrainte, qui manque, et les boutons « Ajouter à Google Agenda » et `.ics` ;
   - **les autres bonnes options** ;
   - **des plans B** quand aucune date ne convient à tout le monde :
     - *« Mardi 22 décembre : il ne manque que Léa »* (bouton pour lui demander sur WhatsApp) ;
     - *« Le faire en deux fois »* : la paire de dates qui permet de voir tout le monde ;
     - la date qui réunit le plus de monde, la meilleure date avec tous les indispensables, et un conseil d'élargir la période ;
   - une **vue d'ensemble** (personnes × jours, en couleurs).
5. L'organisateur valide la date. Tout le monde peut l'ajouter à son agenda ou l'annoncer sur WhatsApp.

### Le calcul (`src/lib/scheduler/engine.ts`)

Pour chaque date de départ possible de la période :

- chaque personne est **libre**, **avec contrainte** (un rendez-vous occupe moins de 40 % du créneau, ou un jour marqué
  « si besoin ») ou **absente** (40 % ou plus du créneau pris, ou jour marqué « pas dispo ») ;
- **présence pondérée** : indispensable = 3, important = 2, si possible = 1 (libre = 1, contrainte = 0,5, absent = 0) ;
- **bonus** : date idéale de l'organisateur (+6 à +10), date proche de la date idéale (jusqu'à +3), jour de la semaine
  préféré (+4), personnes qui ont marqué « idéal » (jusqu'à +6) ;
- **malus** : −30 par personne indispensable absente ;
- les marques manuelles priment sur l'agenda, et les personnes qui n'ont pas encore répondu sont ignorées (et signalées).

### Vie privée

- On ne garde **jamais** le titre, le lieu ou la description des rendez-vous : seulement des plages « occupé ».
- Les liens d'agenda sont lus une seule fois et **ne sont pas stockés**.
- Google : seule l'autorisation « voir les disponibilités » (`calendar.freebusy`) est demandée, et l'accès est **révoqué**
  juste après la lecture.
- Les liens organisateur et participant contiennent des jetons secrets : on ne peut pas modifier la réponse de quelqu'un d'autre.
- L'import de liens refuse les adresses internes (localhost, IP privées), limite la taille à 8 Mo et le temps de réponse à 12 s.

### Activer « Google Agenda en 1 clic » (optionnel)

1. [Google Cloud Console](https://console.cloud.google.com/) → créer un projet → activer **Google Calendar API**.
2. Écran de consentement OAuth : type « Externe », scope `https://www.googleapis.com/auth/calendar.freebusy`.
   En mode « test », ajoutez les adresses Gmail de la famille comme testeurs (100 max). Pour un usage public, Google
   demande une vérification de l'app.
3. Identifiants → ID client OAuth « Application Web » → URI de redirection : `https://VOTRE-DOMAINE/api/google/callback`.
4. Renseignez `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` et `APP_URL` (voir `.env.example`).

Sans ces variables, le bouton Google n'apparaît pas et les autres méthodes restent disponibles.

## 2. Défis en famille

- `/defis` : création du carnet de la famille (prénom, nom de la famille, thèmes). Le lien `/f/…` s'envoie sur WhatsApp.
- `/f/…` : on touche son prénom, puis on voit le défi du jour, la série 🔥, le nombre de défis réussis, les 10 défis de
  chaque thème avec leur progression, les défis proposés par la famille et le classement « qui a fait le plus de défis ».
  Le défi du jour est tiré de façon stable pour la journée (`src/lib/famille/logic.ts`) parmi les défis pas encore faits.
- Tout le monde peut cocher ou décocher un défi avec le lien (comme dans un groupe WhatsApp). Seul le créateur peut
  supprimer une proposition ou changer les thèmes.

### Grands défis sur plusieurs jours (`/grands-defis`)

- Catalogue de 7 concepts (Yes Week, calendrier de l'Avent humain, les enfants aux commandes, roulette de la
  tribu, le grand retour, Mission Mamie, l'échange d'agenda).
- Le créateur lance un défi et reçoit un lien `/d/…/participer` à envoyer (ou à mettre en bio).
- Les proches envoient leurs demandes et choisissent un jour. L'agenda se remplit tout seul (1 à 6 demandes par jour selon
  le défi), et le surplus part « en réserve ».
- Pour le calendrier de l'Avent humain, les surprises restent **cachées au créateur** jusqu'au jour J.
- Pour la roulette, une roue animée (à filmer) tire au sort un proche et une mission.
- Pour chaque jour : **kit vidéo** avec 3 accroches, le texte à l'écran, le plan de tournage seconde par seconde, la légende
  et les hashtags, plus l'**image 9:16 téléchargeable**. Il y a aussi un kit « Épisode 0 » (l'annonce) et un kit « Récap final ».

## Mettre en ligne (pour que les liens marchent)

Les liens envoyés sur WhatsApp ne marchent que lorsque l'app est en ligne : la démo HTML garde les réponses sur le
téléphone qui l'ouvre, et ses liens pointent vers une adresse d'exemple. Pour une vraie adresse, gratuite :

1. Sur [vercel.com](https://vercel.com), « Add New… → Project », puis importez ce dépôt GitHub (branche `main`).
2. Dans le projet Vercel : « Storage → Create Database → Upstash (Redis) », puis « Connect ». Les variables
   `KV_REST_API_URL` / `KV_REST_API_TOKEN` (ou `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`) sont reconnues.
   Sans base, rien ne serait gardé entre deux visites : sur Vercel, le dossier `.data/` ne persiste pas.
3. « Redeploy ». L'adresse du site (`https://<projet>.vercel.app`) est détectée toute seule ; `APP_URL` ne sert que pour
   un nom de domaine à vous, et pour la connexion Google.

### Ce que voit la famille dans WhatsApp

Chaque bouton « Envoyer sur WhatsApp » ouvre WhatsApp avec un message déjà écrit (`src/lib/messages.ts`) : un titre en
gras, une phrase, l'action, et le lien seul sur la dernière ligne. WhatsApp affiche alors une carte d'aperçu avec le
titre de l'événement et une image du calendrier (meilleur jour entouré), générée par `src/app/og/…` (`next/og`, police
Familjen Grotesk dans `assets/fonts/`). Les métadonnées des pages partagées sont dans `src/lib/share-meta.ts`.

Sur un serveur classique (VPS, Docker), `npm run build && npm start` suffit : les données vont dans `.data/`.

## Organisation du code

```
src/
  app/
    planifier/            création d'un événement
    e/[id]/               résultats + gestion (organisateur)
    e/[id]/repondre/      réponse d'un participant (agenda / jours)
    defis/                catalogue des défis
    d/[id]/               agenda du défi + kits vidéo
    d/[id]/participer/    formulaire pour les proches
    api/…                 routes JSON (events, participants, ics, google, defis)
  lib/
    scheduler/            moteur de recherche de date (pur, testé)
    calendar/             lecture .ics (récurrences, fuseaux), Google freeBusy, export .ics / lien Google
    planner/              événements et participants (validation, droits)
    defis/                formats, répartition de l'agenda, kits TikTok
    store/                stockage fichiers ou Upstash Redis
  app/og/                 images d'aperçu des liens (accueil, événement, carnet de défis)
  lib/messages.ts         textes des messages WhatsApp
  components/             calendrier (MonthCalendar), icônes, bouton WhatsApp, kit vidéo, image 9:16…
```

## Limites connues / prochaines étapes

- Pas de comptes utilisateurs : l'accès repose sur des liens secrets (comme Doodle). Gardez le lien organisateur.
- Les agendas connectés par lien ne se resynchronisent pas tout seuls : chaque personne peut ré-importer en 1 clic.
- Google : seul l'agenda principal est lu (pas les agendas secondaires).
- La connexion Google n'a pu être testée qu'avec de faux identifiants (refus de Google et retours d'erreur vérifiés). Le
  téléchargement d'un vrai lien iCal n'a pas pu être testé depuis l'environnement de développement (réseau restreint).
  La lecture des fichiers .ics, elle, est couverte par les tests.
- Idées : rappels automatiques aux retardataires, sondage du lieu et du menu, appli mobile (PWA), accroches générées par IA.
