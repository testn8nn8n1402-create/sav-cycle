# ParcelMargin — prototype

ParcelMargin compare ce que les clients d’une boutique en ligne paient pour la livraison avec ce
que les transporteurs facturent réellement, commande par commande. Il montre les coûts de
livraison non couverts, isole les données incertaines et signale les lignes de facture à vérifier,
sans jamais conclure à une surfacturation sans grille tarifaire de référence.

Cible : boutiques Shopify, WooCommerce ou PrestaShop qui expédient de 100 à 1 000 colis par mois,
en français ou en anglais.

**État : prototype fonctionnel, 100 % local.** Le calcul s’exécute dans le navigateur ; aucun
serveur, aucune base de données, aucune API payante. Aucun déploiement public, aucun paiement et
aucun abonnement n’ont été mis en place.

---

## Sommaire

1. [Démarrage](#démarrage)
2. [Fonctionnalités opérationnelles](#fonctionnalités-opérationnelles)
3. [Analyser vos propres fichiers](#analyser-vos-propres-fichiers)
4. [Règles d’analyse](#règles-danalyse)
5. [Confidentialité et sécurité](#confidentialité-et-sécurité)
6. [Données de démonstration](#données-de-démonstration)
7. [Architecture du code](#architecture-du-code)
8. [Tests et vérifications](#tests-et-vérifications)
9. [Hébergement statique](#hébergement-statique)
10. [Version ouverte dans Claude (page privée)](#version-ouverte-dans-claude-page-privée)
11. [Architecture future (préparée, non développée)](#architecture-future-préparée-non-développée)
12. [Limites connues](#limites-connues)

---

## Démarrage

Prérequis : Node.js 22.12 ou plus récent, npm.

```bash
npm install          # dépendances (une seule fois)
npm run dev          # serveur de développement → http://localhost:5173
```

Autres commandes :

| Commande | Effet |
| --- | --- |
| `npm test` | tests unitaires et de bout en bout (Vitest) |
| `npm run typecheck` | vérification TypeScript stricte |
| `npm run build` | vérification des types puis build de production dans `dist/` |
| `npm run preview` | sert le build de production → http://localhost:4173 |
| `npm run build:artifact` | variante pour une page Claude privée dans `dist-artifact/` (voir plus bas) |
| `npm run demo:generate` | régénère `samples/*.csv` (fichiers de démonstration) |

Pour essayer sans fichier : page d’accueil › **Explorer la démo**, ou **Importer › Charger la
démo**. Aucune inscription.

## Fonctionnalités opérationnelles

Tout ce qui suit fonctionne sur de vrais fichiers CSV, dans le navigateur.

- **Page d’accueil** : le problème des frais non couverts, un exemple chiffré fictif, un
  calculateur sur vos hypothèses (arithmétique pure, avec avertissement), la façon dont l’analyse
  distingue coût non couvert et anomalie de facturation, la confidentialité, les formules
  envisagées (marquées « non disponible dans le prototype », aucun paiement possible) et une FAQ.
  Aucun témoignage, aucun chiffre commercial, aucune promesse d’économie.
- **Import de deux fichiers CSV** (commandes + factures transporteur), par glisser-déposer ou
  sélection :
  - détection de l’encodage (UTF-8 avec ou sans BOM, UTF-16 avec BOM, sinon Windows-1252) et du
    séparateur (`,` `;` tabulation `|`, choisi d’après l’en-tête et la régularité des lignes ;
    ligne Excel `sep=;` reconnue) ;
  - refus explicite des classeurs Excel, des fichiers binaires ou vides, des fichiers de plus de
    200 Mo, 300 000 lignes ou 500 colonnes ;
  - **association des colonnes** proposée automatiquement (en-têtes français, anglais et
    allemands), modifiable champ par champ, avec exemples de valeurs, aperçu des premières lignes
    et contrôle des colonnes utilisées deux fois ;
  - colonnes de données personnelles (noms, adresses, e-mails, téléphones) repérées, jamais
    nécessaires et masquées dans les aperçus ;
  - format des valeurs : séparateur décimal, ordre des dates (avec alerte en cas d’ambiguïté),
    devise par défaut, nom du transporteur si le fichier n’en contient pas. La devise par défaut
    est lue dans la colonne devise, les montants (`CHF 9.70`, `6,95 €`) ou leurs en-têtes
    (`Betrag CHF`, `Montant HT (€)`) ; à défaut, elle est reprise de l’autre fichier ; sinon
    CHF, marqué « à confirmer » ;
  - réglages TVA : base de chaque fichier (TTC, HT ou inconnue, pré-remplie d’après l’en-tête),
    base de comparaison (HT ou TTC), taux par devise ; traitement des exports multi-lignes ;
  - option de mémorisation des associations sur l’appareil (désactivée par défaut, noms de
    colonnes uniquement).
- **Moteur d’analyse déterministe** (voir [Règles d’analyse](#règles-danalyse)).
- **Tableau de bord**, par devise :
  - coûts non couverts, part des coûts transporteur, commandes analysées, frais facturés, coûts
    réels, résultat net et couverture, commandes non rapprochées et à vérifier ;
  - graphiques par période (mois ou semaine), par transporteur, et composition des coûts
    (affranchissement, carburant, suppléments, retours), chacun avec sa vue en tableau ;
  - récapitulatif des statuts et des signaux ;
  - exports CSV.
- **Commandes** : recherche par référence ou numéro de suivi, filtres (statut, transporteur,
  devise, écarts non couverts), tri, pagination, fiche détaillée (lignes transporteur rattachées,
  méthode de rapprochement, contrôles, numéros de ligne des fichiers d’origine) et export de la
  sélection.
- **Contrôles** : signaux classés par catégorie (facturation, rapprochement, qualité des données,
  cohérence devises/TVA, informations). Chaque signal indique sa gravité, s’il est bloquant, ce
  qu’il faut faire et les lignes concernées. S’y ajoutent la liste des lignes transporteur sans
  commande et, en démo, les anomalies volontaires.
- **Simulateur** : forfait unique et/ou livraison gratuite dès un sous-total, recalculés sur les
  commandes confirmées. Affiche actuel / simulé / différence et la courbe du résultat net selon le
  seuil. Il précise qu’il ne prédit pas le comportement des clients.
- **Exports CSV** : commandes, lignes transporteur, contrôles et synthèse, au format Excel
  européen (`;` et virgule décimale) ou standard (`,` et point décimal). Les cellules qui
  ressembleraient à des formules sont neutralisées.
- **Confidentialité** : page dédiée, effacement de l’analyse en mémoire et des préférences.
- **Interface** en français et en anglais, navigation latérale, responsive. Vérifiée sans
  débordement horizontal de 320 à 1 440 px.

## Analyser vos propres fichiers

**Fichier des commandes** (export Shopify, WooCommerce, PrestaShop ou équivalent).

| Champ | Obligatoire | Exemple d’en-tête reconnu |
| --- | --- | --- |
| Référence de commande | oui | `Name`, `Order number`, `Numéro de commande` |
| Frais de livraison payés par le client | oui | `Shipping`, `Frais de port`, `Versandkosten` |
| Numéro(s) de suivi | non, recommandé | `Tracking Number`, `Numéro de suivi` |
| Date de commande | non | `Created at`, `Date de commande` |
| TVA sur la livraison | non | `Shipping Tax`, `TVA livraison` |
| Sous-total des articles | non (requis pour le simulateur de seuil) | `Subtotal` |
| Devise | non | `Currency`, `Devise` |
| Annulation | non | `Cancelled at` |

**Fichier transporteur** (détail de facture, une ligne par prestation).

| Champ | Obligatoire | Exemple d’en-tête reconnu |
| --- | --- | --- |
| Montant facturé | oui | `Montant HT`, `Montant HT (€)`, `Amount`, `Net Charge Amount`, `Betrag CHF` |
| N° de suivi **ou** référence de commande | au moins un des deux | `N° de suivi`, `Référence expéditeur` |
| N° de ligne de facture, n° de facture | non (distinguent un export en double d’un doublon) | `N° ligne`, `N° facture` |
| Date d’expédition, devise, transporteur | non | `Date d'expédition`, `Devise`, `Transporteur` |
| Montant de TVA | non (conversion HT ↔ TTC exacte) | `TVA` |
| Libellé / type de frais | non (composition des coûts) | `Libellé`, `Prestation`, `Charge Description`, `Leistung` |

Aucun nom, adresse, téléphone ou e-mail de client n’est demandé.

Fichiers Excel : enregistrez-les d’abord au format CSV (*Fichier › Enregistrer sous › CSV*).

## Règles d’analyse

Le moteur (`src/domain/engine/`) est une fonction pure et déterministe : mêmes fichiers et mêmes
réglages donnent toujours le même résultat (pas d’horloge, pas d’aléatoire, ordre stable). Sa
version (`ENGINE_VERSION`) change quand une règle modifie les résultats.

**Montants.** Ils sont manipulés en centimes entiers, sans virgule flottante. Un montant à trois
décimales est arrondi au centime et signalé. Formats lus : `12.50`, `12,50`, `1'234.50` (Suisse),
`1 234,50` (France), `1,234.50` et `$9.12` (États-Unis), avoirs `-4.50`, `(4.50)`, `4.50-` ou
`-$4.50`, devise dans la cellule (`CHF 12.50`, `6,95 €`, `9,12 $US`). Le séparateur décimal est
choisi pour toute la colonne, jamais deviné ligne par ligne.

**Même base fiscale.** Chaque fichier a une base déclarée : TTC, HT ou inconnue. Les deux côtés
sont ramenés à la base de comparaison (HT par défaut) :

- même base : montant inchangé ;
- montant de TVA présent sur la ligne : conversion exacte ;
- sinon : taux de la devise (0 % accepté pour l’export), arrondi au centime.

Une base inconnue ou un taux manquant place la commande *à vérifier*. TTC et HT ne sont jamais
comparés entre eux.

**Devises séparées.** Les devises ne sont jamais additionnées ni converties : chaque devise a ses
propres totaux. Une ligne transporteur dans une autre devise que sa commande rend la commande
*à vérifier*. L’application de la devise par défaut est signalée. Un montant écrit `$9.12`
indique seulement « un dollar » : il est accepté si la devise de la ligne est une devise dollar
(USD, CAD, AUD, NZD, SGD, HKD, MXN) et rend la ligne *à vérifier* sinon.

**Exports multi-lignes (Shopify).** Les lignes d’une même commande sont regroupées par
référence normalisée (`#1001`, `1001` et `01001` désignent la même commande). En mode « montant
par commande » :

- les frais répétés sur chaque article ou laissés vides sur les lignes secondaires comptent une
  seule fois ;
- deux valeurs différentes pour une même commande constituent un signal bloquant ; elles ne sont
  jamais additionnées.

Le mode « montant par ligne » additionne les lignes.

**Rapprochement**, dans cet ordre :

1. par référence de commande ;
2. par numéro de suivi du fichier des commandes ;
3. par numéro de suivi repris d’une autre ligne du même colis (cas d’un supplément facturé plus
   tard).

Si la référence et le suivi désignent des commandes différentes, ou si un même suivi renvoie à
plusieurs commandes, la ligne n’est attribuée à aucune et chaque commande concernée est
signalée. Rien n’est deviné.

**Données manquantes.**

- Une commande sans ligne transporteur est *non rapprochée*. Le message indique si sa date
  dépasse la période facturée.
- Une ligne transporteur sans commande est listée à part et n’entre dans aucun total confirmé.
- Un colis du fichier des commandes absent des factures rend la commande *à vérifier*, son coût
  étant probablement incomplet.

**Catégories de frais.** Le libellé classe chaque ligne : transport de base, carburant,
suppléments, retours, droits de douane, TVA ou non classé. Les droits et la TVA d’importation
refacturés ne sont pas des frais de livraison : ils sont exclus du coût et signalés. Les
mots-clés sont en français, anglais et allemand, mots composés compris (« Transportation
Charge », « Colissimo Domicile sans signature », « Treibstoffzuschlag »).

**Avoirs et montants négatifs.** Un avoir est déduit du coût de sa commande et signalé. Un coût
net négatif est un signal bloquant.

**Doublons : signalés, jamais supprimés.** Sont comparées les lignes d’un même colis ayant même
libellé, montant, devise et date. Avec le même n° de ligne de facture, il s’agit de la même ligne
exportée deux fois. Sinon, c’est un doublon de facturation possible. Dans les deux cas, le coût de
la commande ne peut pas être confirmé avant vérification.

**Statuts.**

| Statut | Condition | Dans les totaux confirmés ? |
| --- | --- | --- |
| Confirmée | rapprochée, montants comparables, aucun signal bloquant | oui |
| À vérifier | au moins un signal bloquant, ou montant non comparable | non (sommes indicatives affichées à part) |
| Non rapprochée | aucun coût transporteur trouvé | non |
| Exclue | annulée sans coût transporteur | non |

Une commande annulée qui a quand même été facturée est *à vérifier*, pas exclue : ce coût est
réel.

**Indicateurs** (commandes confirmées, par devise) :

- écart = coût transporteur − frais payés par le client ;
- non couvert = Σ max(0, écart) ;
- part non couverte = non couvert ÷ coût ;
- résultat net = frais payés − coût ;
- couverture = frais payés ÷ coût.

**Coût non couvert et anomalie de facturation sont distincts.**

- Un coût non couvert est un constat sur vos prix de livraison : le client a payé moins que ce
  que le transport a coûté.
- Les signaux de facturation (doublons, avoirs, colis inconnus) sont des points à vérifier sur la
  facture originale.
- Sans grille tarifaire contractuelle, ParcelMargin n’affirme jamais qu’un transporteur a
  surfacturé.

## Confidentialité et sécurité

- **Traitement local.** Les fichiers sont lus avec l’API File du navigateur et ne quittent pas
  l’appareil. Résultats et fichiers restent en mémoire : fermer ou recharger l’onglet les efface.
- **Aucune connexion sortante possible en production.** Le build injecte une
  Content-Security-Policy avec `connect-src 'none'` (voir `vite.config.ts`) : fetch, XHR,
  WebSocket et beacon sont bloqués par le navigateur. La démo est générée localement, rien n’est
  téléchargé. Aucune police, aucun script ni aucune statistique ne viennent d’un tiers.
  La version ouverte dans Claude n’a pas cette CSP : c’est la politique du cadre de Claude qui
  s’applique (voir [plus bas](#version-ouverte-dans-claude-page-privée)).
- **Stockage sur l’appareil** (`localStorage`, préfixe `parcelmargin.`) limité à la langue et,
  sur demande explicite, aux associations de colonnes (noms d’en-têtes, jamais de valeurs).
  Effaçable depuis la page Confidentialité.
- **Données personnelles.** Jamais requises. Les colonnes repérées comme telles sont signalées
  et masquées dans les aperçus.
- **Injection de formules CSV.** Dans les exports, toute cellule texte commençant par
  `=`, `+`, `-`, `@`, tabulation ou retour chariot (y compris leurs variantes pleine largeur) est
  préfixée d’une apostrophe. Les valeurs numériques sont écrites comme nombres.
- **Validation des fichiers** : type, taille, encodage, structure tabulaire, nombre de lignes et
  de colonnes. Les identifiants abîmés par un tableur (`9,87654E+11`) sont signalés.

## Données de démonstration

`src/domain/demo/generate.ts` génère, de façon déterministe (graine fixe), deux fichiers fictifs :

- un export de commandes de style Shopify : 180 commandes sur 304 lignes, une ligne par article,
  virgule et point décimal, CHF et EUR ;
- un détail de factures en français : 270 lignes, point-virgule, virgule décimale, dates
  jj.mm.aaaa, trois transporteurs inventés (PostAlpine, Velocis Express, EuroColis).

Ils contiennent des commandes en plusieurs colis, des suppléments, des avoirs, des retours, des
droits de douane et **26 anomalies volontaires**. La liste figure dans l’écran *Contrôles* en
mode démo. Noms, e-mails (domaine réservé `example.invalid`), transporteurs et prix sont
inventés.

En démo, la base TTC/HT et les taux sont pré-réglés. Importés à la main, les fichiers de
`samples/` donnent le même résultat si l’on indique « TTC » et 8,1 % pour les commandes en CHF
et 0 % pour celles en EUR.

## Architecture du code

```
src/
  domain/              logique métier pure : ni React ni DOM, entièrement testée
    csv/               décodage des octets (encodages) et lecture CSV (PapaParse)
    mapping/           champs attendus, suggestions de colonnes, repérage des données personnelles
    parsers/           montants, dates, devises, identifiants, catégories de frais
    normalize/         cellules → lignes typées (OrderRow, CarrierRow)
    engine/            regroupement, rapprochement, TVA, doublons, signaux, synthèses
    simulator/         scénarios de prix de livraison et balayage des seuils
    report/            exports CSV et composition des coûts
    demo/              générateur des fichiers fictifs et de la vérité attendue
    pipeline.ts        fichier associé → analyse
    types.ts           types partagés
  app/                 état en mémoire (Context + reducer), routeur, lecture de fichiers, préférences
  i18n/                dictionnaires FR/EN typés, formatage localisé (montants, dates, pourcentages)
  components/          interface : composants, graphiques Recharts, mises en page
  pages/               écrans : accueil, import, tableau de bord, commandes, contrôles, simulateur…
tests/                 test de bout en bout sur la démo
samples/               fichiers CSV de démonstration
scripts/               régénération des fichiers de démonstration
```

Flux : `File` → `decodeBytes` → `parseCsvText` → `suggestMapping` (puis vos corrections) →
`normalize` → `analyze` → `AnalysisResult`, consommé par les écrans et les exports.

Choix principaux :

- **Vite + React 19 + TypeScript strict.** Application statique, sans serveur.
- **Tailwind 4.** Identité originale : bleu nuit, blanc, gris clair, émeraude.
- **Recharts.** Chargé seulement avec le tableau de bord et le simulateur.
- **Graphiques.** Chaque graphique a une vue en tableau ; les couleurs de séries ont été
  validées pour les daltonismes courants, et les statuts sont toujours accompagnés d’une icône et
  d’un libellé.
- **Langues.** Le dictionnaire français fait référence. Le dictionnaire anglais est typé sur lui :
  une clé manquante empêche la compilation.

## Tests et vérifications

```bash
npm test             # 293 tests
npm run build        # types + build de production
```

| Fichier | Contenu |
| --- | --- |
| `src/domain/parsers/parsers.test.ts` | montants (formats suisses, européens, anglais), dates, devises, identifiants, catégories |
| `src/domain/mapping/mapping.test.ts` | suggestions de colonnes, données personnelles, validations |
| `src/domain/engine/engine.test.ts` | règles du moteur sur des exemples calculés à la main : multi-colis, multi-lignes Shopify, TVA, devises, avoirs, doublons, conflits, statuts |
| `tests/demo.test.ts` | bout en bout : chaque commande de la démo a le coût et le statut attendus |
| `src/domain/report/*.test.ts` | exports CSV (formules neutralisées, formats), composition des coûts |
| `src/domain/simulator/simulate.test.ts` | scénarios et seuils |
| `src/domain/csv/csv.test.ts` | encodages, séparateurs (dont export français `;` à virgule décimale), guillemets |
| `src/app/app.test.ts` | saisie des montants, formatage, état de l’application, démo préparée comme un import réel |
| `src/app/router.test.ts` | navigation par `#nom` de la page Claude : chaque écran, ancres de l’accueil, noms réservés |
| `src/app/download.test.ts` | réponses de la capacité d’enregistrement de Claude (refus, attente, indisponible) |

L’interface a aussi été parcourue dans Chromium sur le build de production :

- démo, filtres, fiche commande, contrôles, simulateur, changement de langue ;
- import manuel des deux fichiers de `samples/`, qui donne le même résultat que la démo ;
- import de fichiers fictifs de type États-Unis (Shopify + facture en `$`), France (PrestaShop
  au `;` + facture Colissimo en Windows-1252) et Suisse (WooCommerce + facture de type Poste) ;
- affichage du téléphone 320 px à l’écran 1 440 px, sans débordement ni mot coupé en deux
  (les montants du tableau de bord s’adaptent à la largeur de leur carte).

Aucune requête externe, aucune erreur console et aucune violation CSP n’ont été relevées.
Un audit axe-core (WCAG 2.1 A/AA) de chaque écran ne relève aucune violation.

La variante pour Claude (`dist-artifact/`) a été parcourue de la même façon, servie sous un
chemin profond inconnu : navigation par `#nom`, retour arrière, rechargement, lien d’évitement,
démo, import manuel, exports avec une imitation de la capacité d’enregistrement (accepté, refusé,
déjà en cours, indisponible), retour de la démo après rechargement, téléphone. Elle a aussi été
ouverte dans une copie locale du cadre de Claude, sans erreur.

## Hébergement statique

`npm run build` produit des fichiers statiques dans `dist/`. Ils peuvent être servis par
n’importe quel hébergeur statique. **Aucun déploiement public n’a été effectué** (seule une page
Claude privée existe, voir la section suivante).

- Les URL `/app/...` sont gérées par l’application : configurez un *fallback* vers `index.html`
  (sans quoi un rechargement sur `/app/dashboard` renvoie une 404). `npm run dev` et
  `npm run preview` le font déjà.
- La CSP est dans une balise `<meta>`. Chez l’hébergeur, envoyez-la aussi en en-tête HTTP, avec
  `frame-ancestors 'none'`, qui ne peut pas être défini par `<meta>`.

## Version ouverte dans Claude (page privée)

`npm run build:artifact` produit dans `dist-artifact/` (non versionné) une variante destinée à
être publiée comme page Claude privée (*artifact*), pour ouvrir l’application sans rien installer.
Le code est le même ; seules changent les contraintes du cadre isolé dans lequel Claude affiche la
page (`src/app/host.ts`, `vite.config.ts`) :

| | Build normal | Page Claude |
| --- | --- | --- |
| Navigation | chemins `/app/...` (History API) | `#import`, `#dashboard`, `#orders`, `#controls`, `#simulator`, `#privacy` : le cadre ne transmet qu’un `#nom` simple. Les ancres de l’accueil (`#how`, `#faq`…) restent des ancres |
| Fichiers | chemins absolus | chemins relatifs (`./assets/…`) |
| Sécurité | CSP `connect-src 'none'` | pas de CSP propre : celle du cadre bloque les connexions vers d’autres sites, et notre `script-src 'self'` bloquerait le script que Claude ajoute à la page |
| Exports CSV | téléchargement direct | capacité `downloads` de Claude, qui demande en général une confirmation. Boutons masqués tant qu’elle n’a pas répondu, message si elle est indisponible |
| Nouvelle version publiée | — | Claude recharge la page : la démo revient d’elle-même ; les fichiers importés ne sont jamais confiés à Claude et sont à réimporter |
| Chargement | script dans `<head>` | une ligne d’attente s’affiche, puis le script (≈ 480 kB) se charge juste après le premier affichage, sans quoi Claude montre la page en retard |
| Textes de confidentialité | décrivent la CSP | décrivent le cadre de Claude |

La page est publiée en privé : seul le propriétaire du compte la voit, et c’est lui qui décide de
la partager depuis claude.ai.

## Architecture future (préparée, non développée)

Rien de ce qui suit n’est implémenté. Voici où chaque évolution s’insérerait.

- **Intégration Shopify en lecture seule.**
  - Le moteur ne dépend pas du CSV : il consomme des `OrderRow` normalisées
    (`src/domain/types.ts`). Un connecteur produirait ces mêmes lignes depuis l’API Admin
    (commandes : référence, frais et taxe de livraison, sous-total, devise, numéros de suivi,
    annulation), sans demander de champ client.
  - Il exigerait un petit serveur pour l’OAuth (le jeton ne peut pas vivre dans le navigateur),
    une mise à jour de la politique de confidentialité et l’ouverture de `connect-src` vers ce
    serveur.
  - Les transporteurs resteraient importés en CSV.
- **Abonnements.** Encaissement par un prestataire de paiement via ce même serveur. La section
  des formules est déjà présentée comme non disponible.
- **Analyses récurrentes.**
  - Le résultat (`AnalysisResult`) est une donnée sérialisable, versionnée par
    `ENGINE_VERSION`, avec synthèses mensuelles et hebdomadaires par devise.
  - Stocker ces synthèses, sur consentement, permettrait de comparer les mois sans conserver les
    fichiers.
- **Notifications.** Elles se calculeraient sur ces synthèses : hausse de la part non couverte,
  nouveaux signaux bloquants, lignes sans commande.
- **Allemand.**
  - Ajouter `src/i18n/locales/de.ts`, typé sur le français : le compilateur liste chaque texte
    manquant.
  - Déclarer `de` dans `LANGS` et `LOCALE_OF` (`de-CH`).
  - Les en-têtes de colonnes allemands sont déjà reconnus.
- **Pages SEO et calculateurs gratuits.**
  - Les pages marketing devraient être pré-rendues en HTML statique : l’application actuelle est
    rendue côté client.
  - Le calculateur de l’accueil est un calcul pur, réutilisable sur des pages dédiées : seuil de
    livraison gratuite, conversion HT/TTC, coût par colis.

## Limites connues

- **Formats de marché testés sur des fichiers fictifs seulement.**
  - Des fichiers inspirés d’exports Shopify (États-Unis, `$`, dates mois/jour), PrestaShop
    (France, `;`, virgule décimale, Windows-1252) et WooCommerce (Suisse), et de factures de type
    FedEx, Colissimo et Poste suisse (`1'020.00`, dates `16.09.2026`) passent l’import et
    l’analyse.
  - Aucun export réel de transporteur ou de plateforme n’a été testé. Il n’y a pas de profil
    par transporteur : l’association des colonnes est proposée d’après les en-têtes, puis
    confirmée par l’utilisateur.
  - Les factures PDF ne sont pas lues.
  - Sans TVA (États-Unis), il faut choisir « HT » des deux côtés ; la taxe de vente américaine
    n’est pas traitée à part.
- **Pas de contrôle tarifaire.**
  - Sans grille contractuelle importée, les anomalies de facturation restent des signaux, jamais
    des surfacturations établies.
  - Le classement des libellés (mots-clés FR/EN/DE) peut laisser des frais en « non classé ».
- **Pas de conversion de change.** Les devises restent séparées. Seules les devises à deux
  décimales sont gérées correctement.
- **CSV uniquement.** Les classeurs Excel doivent être enregistrés en CSV.
- **Pas d’historique.** Les données sont en mémoire : recharger la page efface l’analyse.
- **Analyse sur le fil principal** (pas de Web Worker) : un très gros fichier peut figer
  l’onglet quelques secondes.
- **Un seul transporteur par commande dans les graphiques.** Une commande multi-transporteurs est
  rattachée à celui qui porte la plus grande part de son coût. Les commandes sans date sont
  exclues des graphiques par période, et une note l’indique.
- **Simulateur.** Il recalcule le passé à volumes, paniers et coûts inchangés ; ce n’est pas
  une prévision.
- **Interface.**
  - Français et anglais uniquement ; thème clair uniquement.
  - En `fr-CH`, les montants s’écrivent avec un point (`693.70 CHF`) et les pourcentages avec
    une virgule (`53,7%`), selon les conventions CLDR du navigateur.
- **Page Claude.** Vérifiée dans Chromium et dans une copie locale du cadre de Claude, pas dans
  les applications Claude elles-mêmes. L’export y passe par une confirmation de Claude et peut
  être indisponible dans certaines applications mobiles ; une nouvelle version publiée pendant
  l’utilisation recharge la page, et les fichiers importés sont alors à réimporter.
- **Accessibilité.** L’audit automatique axe-core (WCAG 2.1 A et AA, bonnes pratiques) ne relève
  aucune violation sur les écrans de l’application. Aucun test n’a été fait avec un lecteur
  d’écran ni avec des utilisateurs.
- **Code.** Le dépôt contient un fichier `sav` antérieur à ce prototype (brouillon de
  `package.json` Next.js) ; il n’a pas été modifié.
