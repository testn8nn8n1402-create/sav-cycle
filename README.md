# SAV Cycle 🇨🇭

Planificateur de **repas + courses malins pour étudiants en Suisse**.
Tu règles ton profil (foyer, budget, équipement de cuisine, cuisines, régime,
localisation), l'app génère un **menu pour toute la semaine**, la **liste de
courses optimisée**, te dit **où et quand acheter au meilleur prix**, compare
**magasin vs livraison** (frais de port et jours de livraison compris), et peut
t'envoyer le tout **par email** le jour que tu choisis.

> **Stack** : Next.js 14 (App Router) · React 18 · TypeScript · Tailwind CSS.
> Aucune base de données requise pour l'usage de base — le profil vit dans le
> navigateur (`localStorage`).

---

## ⚠️ Important — à lire avant tout

**Il n'existe aucune API publique de prix en temps réel** des enseignes suisses
(Migros, Coop, Denner, Aldi, Lidl…). Personne ne peut donc « se connecter en
direct » aux prix réels de tous les commerces.

Cette app utilise un **jeu de données suisse représentatif** (prix typiques par
enseigne, frais de livraison, jours de livraison) — clairement étiqueté comme
tel partout dans l'interface. Le code est **architecturé pour brancher une vraie
source** quand elle existe (scraper, partenariat, API). Voir
[« Passer en prix réels »](#passer-en-prix-réels).

De même, l'**envoi réel d'emails** nécessite une clé d'API (Resend) et un
planificateur (cron). Sans clé, l'app fonctionne en **mode aperçu**.

---

## Démarrer

```bash
npm install
npm run dev        # http://localhost:3000
# ou
npm run build && npm run start
```

Copie `.env.example` en `.env` pour configurer l'email (optionnel).

---

## Comment ça marche

```
Profil (onboarding)
   │
   ▼
generateWeekPlan()      ← filtre par équipement, régime, allergies, temps ;
   │                       privilégie tes cuisines ; vise ton budget
   ▼
buildShoppingList()     ← agrège les ingrédients → paquets à acheter
   │
   ▼
optimize()              ← magasin le moins cher, répartition multi-magasins,
                          livraison vs retrait (frais + jour), meilleur moment
```

Tout est dans `src/lib/` :

| Fichier | Rôle |
|---|---|
| `lib/types.ts` | Types partagés |
| `lib/data/chains.ts` | Enseignes + options de livraison |
| `lib/data/products.ts` | Catalogue produits + prix de référence |
| `lib/data/recipes.ts` | Bibliothèque de recettes (besoins équipement/régime) |
| `lib/data/stores.ts` | Magasins géolocalisés (échantillon) |
| `lib/engine/pricing.ts` | Prix d'un produit par enseigne |
| `lib/engine/mealPlanner.ts` | Génération du menu de la semaine |
| `lib/engine/shoppingList.ts` | Agrégation de la liste de courses |
| `lib/engine/optimizer.ts` | **Le cœur** : magasin/livraison + meilleur moment |
| `lib/engine/geo.ts` | Distance (Haversine) + magasins proches |
| `lib/engine/week.ts` | Pipeline complet `profil → semaine` |
| `lib/email/template.ts` | Rendu de l'email (HTML + texte) |
| `lib/email/send.ts` | Envoi via Resend (ou mode aperçu) |

### L'algorithme « meilleur moment » (contexte suisse)

Encodé dans `optimizer.ts` (`bestTimeTips`) — heuristiques réelles du marché
suisse, personnalisées selon ton jour de courses :

- **Aktions le mardi** chez Migros/Coop (nouvelles promos hebdo) ;
- **démarques de fin de journée** (surtout samedi, avant la fermeture dominicale) ;
- **éviter l'affluence** du samedi midi ;
- **basiques chez les discounters** (Denner/Aldi/Lidl) ;
- **marques premier prix** (M-Budget / Prix Garantie) ;
- **anti-gaspi** (Too Good To Go).

---

## Email hebdomadaire

### 1. Activer l'envoi réel

1. Crée un compte sur [Resend](https://resend.com), vérifie un domaine, génère une clé.
2. Dans `.env` :
   ```
   RESEND_API_KEY=re_xxx
   EMAIL_FROM="SAV Cycle <courses@ton-domaine.ch>"
   ```
3. Le bouton « Envoyer » du dashboard et la route `/api/weekly` enverront alors
   de vrais emails. (Le code n'a aucune dépendance email : il appelle l'API
   Resend via `fetch` — remplaçable par SMTP/SendGrid/Postmark.)

### 2. Programmer l'envoi chaque semaine

La route `POST /api/weekly` est protégée par `CRON_SECRET` et attend une liste
de profils (`{ "profiles": [...] }`). En production, cette liste vient de ta base
d'abonnés.

**Exemple avec Vercel Cron** (`vercel.json`) :

```json
{
  "crons": [{ "path": "/api/weekly", "schedule": "0 6 * * 2" }]
}
```

(Ici mardi 6h — adapte au jour choisi par l'utilisateur. Pour un envoi par
utilisateur à son jour, déclenche quotidiennement et filtre par `shoppingDay`.)

Ou avec un **crontab / GitHub Action** :

```bash
curl -X POST https://ton-app.ch/api/weekly \
  -H "Authorization: Bearer $CRON_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"profiles": [ ... ]}'
```

---

## Passer en prix réels (sans API payante)

L'app lit les prix via `engine/pricing.ts` → `packPrice()`, qui regarde d'abord
un **snapshot de prix réels** (`lib/data/priceSnapshot.ts`) puis retombe sur les
prix de démonstration. **Remplir ce snapshot = avoir des prix réels.** Rien
d'autre ne change (planner, optimiseur, email, UI).

### La vraie méthode

Aucune API payante n'est nécessaire. On récupère les prix là où ils sont publiés :

| Enseigne | Source de prix | Technique |
|---|---|---|
| **Migros / Coop** | boutique en ligne | appeler les **endpoints JSON internes** du shop (repérés via l'onglet Réseau du navigateur) → prix structurés |
| **Aldi / Lidl** | prospectus hebdo (PDF/image) | une **IA de vision open source** (Llama-Vision / Qwen-VL via **Ollama**, local, gratuit) lit le prospectus → `{nom, prix}` |
| **Denner / Volg / Spar** | peu/pas en ligne | partiel ou saisie manuelle |

> ℹ️ L'IA ne « navigue » pas toute seule : **le fetch reste une requête HTTP**.
> L'IA sert à **lire** les prospectus et surtout à **faire correspondre** un
> article scrapé (« Barilla Spaghetti 500g ») à nos produits génériques
> (« pasta »).

### Le script

`scripts/refresh-prices.mjs` fait tout le pipeline (fetch → IA → normalisation →
écriture du snapshot). Il est **documenté et prêt à remplir** — il faut encore
brancher les vraies sources (`fetchMigros`, `fetchCoop`, prospectus).

```bash
# Sur un serveur / en local (réseau ouvert). Pour l'IA locale : ollama serve
node scripts/refresh-prices.mjs
```

Branche-le en cron hebdo pour rafraîchir les prix automatiquement.

### ⚠️ Contraintes réelles

- **Pas « tous » les commerces** : Migros/Coop oui, discounters partiel, le
  reste peu ou pas.
- **Réseau du sandbox Claude** : il bloque migros.ch/coop.ch — le scraping ne
  peut pas tourner *ici*, seulement sur ton serveur / en local.
- **CGU** : ces sites interdisent le scraping massif. Reste raisonnable (usage
  perso, délais entre requêtes) ; à grande échelle, il faut un vrai accord.

---

## Pour aller plus loin

- **Comptes & persistance** : brancher une base (Postgres/Supabase) pour stocker
  les profils et la liste d'abonnés au lieu du `localStorage`.
- **Vraies positions de magasins** : remplacer `stores.ts` par OpenStreetMap /
  l'annuaire des enseignes.
- **Promotions en direct** : intégrer les catalogues d'Aktions hebdomadaires.
- **Préférences de recettes** : apprentissage des plats aimés / jetés.

---

_Projet de démonstration. Prix et magasins représentatifs, pas de données
officielles en temps réel._
