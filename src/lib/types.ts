// ============================================================================
// Types partagés — SAV Cycle
// ============================================================================

export type Cuisine =
  | "suisse"
  | "italienne"
  | "asiatique"
  | "mexicaine"
  | "indienne"
  | "mediterraneenne"
  | "americaine"
  | "vegetarienne";

export const CUISINE_LABELS: Record<Cuisine, string> = {
  suisse: "Suisse",
  italienne: "Italienne",
  asiatique: "Asiatique",
  mexicaine: "Mexicaine",
  indienne: "Indienne",
  mediterraneenne: "Méditerranéenne",
  americaine: "Américaine",
  vegetarienne: "Végétarienne",
};

export type Diet = "omnivore" | "vegetarien" | "vegan" | "sans_porc";

export const DIET_LABELS: Record<Diet, string> = {
  omnivore: "Omnivore",
  vegetarien: "Végétarien",
  vegan: "Végan",
  sans_porc: "Sans porc",
};

// Équipement de cuisine, demandé au tout début de l'app.
export interface Equipment {
  burners: 2 | 4; // nombre de plaques
  oven: boolean; // four
  microwave: boolean; // micro-ondes
}

export interface GeoLocation {
  lat: number;
  lng: number;
  label?: string; // ex. "Lausanne"
}

// Profil complet d'un utilisateur, construit pendant l'onboarding.
export interface Profile {
  householdSize: number; // nombre de personnes
  weeklyBudgetChf: number; // budget courses / semaine
  mealsPerDay: 1 | 2 | 3; // ex. midi + soir = 2
  cuisines: Cuisine[]; // cuisines préférées
  diet: Diet;
  allergies: string[]; // mots-clés d'ingrédients à éviter
  equipment: Equipment;
  maxPrepMinutes: number; // temps de prépa max par repas
  location?: GeoLocation;
  city?: string;
  email?: string;
  shoppingDay: Weekday; // jour choisi pour faire les courses
  deliveryPreference: "magasin" | "livraison" | "peu_importe";
}

export type Weekday =
  | "lundi"
  | "mardi"
  | "mercredi"
  | "jeudi"
  | "vendredi"
  | "samedi"
  | "dimanche";

export const WEEKDAYS: Weekday[] = [
  "lundi",
  "mardi",
  "mercredi",
  "jeudi",
  "vendredi",
  "samedi",
  "dimanche",
];

// Identifiant d'enseigne.
export type ChainId =
  | "migros"
  | "coop"
  | "denner"
  | "aldi"
  | "lidl"
  | "volg"
  | "spar";

export interface Chain {
  id: ChainId;
  name: string;
  tier: "discount" | "standard" | "premium";
  // Indice de prix relatif (1.0 = référence). Sert à nuancer les prix génériques.
  priceIndex: number;
  // Livraison à domicile proposée ?
  delivery?: DeliveryOption;
  notes?: string;
}

export interface DeliveryOption {
  provider: string; // ex. "Migros Online"
  flatFeeChf: number; // frais de livraison de base
  freeThresholdChf: number | null; // livraison gratuite au-dessus de ce montant
  minOrderChf: number; // commande minimum
  leadTimeDays: number; // délai avant réception (jours)
  deliveryDays: Weekday[]; // jours de livraison possibles
  notes?: string;
}

// Un magasin physique géolocalisé.
export interface Store {
  id: string;
  chain: ChainId;
  name: string;
  city: string;
  lat: number;
  lng: number;
}

// Catégorie de produit (unité de référence).
export type Unit = "kg" | "l" | "piece" | "pack";

// Un "concept produit" générique (ex. « Pâtes 500 g ») avec un prix de référence
// et la liste des enseignes qui le vendent. Le prix réel par enseigne est dérivé
// du prix de référence et de l'indice de prix de l'enseigne.
export interface Product {
  id: string;
  name: string;
  category: string;
  unit: Unit;
  // Taille d'un conditionnement standard, dans l'unité ci-dessus (ex. 0.5 pour 500 g).
  packSize: number;
  // Prix de référence (CHF) pour un conditionnement, enseigne "standard".
  refPriceChf: number;
  // Enseignes qui proposent ce produit.
  availableAt: ChainId[];
  tags?: string[];
  budgetLine?: boolean; // existe en marque propre premier prix (M-Budget / Prix Garantie)
}

// Ingrédient d'une recette : référence un produit + quantité nécessaire par portion.
export interface RecipeIngredient {
  productId: string;
  // Quantité par portion, dans l'unité du produit (ex. 0.12 kg de poulet / personne).
  qtyPerServing: number;
  optional?: boolean;
}

export type MealSlot = "midi" | "soir";

export interface Recipe {
  id: string;
  title: string;
  cuisine: Cuisine;
  diet: Diet[]; // régimes compatibles
  // Besoins en équipement.
  burnersNeeded: 0 | 1 | 2; // plaques utilisées simultanément
  needsOven: boolean;
  needsMicrowave: boolean;
  prepMinutes: number;
  servings: number; // portions de base de la recette (pour info)
  ingredients: RecipeIngredient[];
  steps: string[];
  tags?: string[];
  slot?: MealSlot[]; // moments conseillés
}

// ---------------------------------------------------------------------------
// Sorties des moteurs
// ---------------------------------------------------------------------------

export interface PlannedMeal {
  day: Weekday;
  slot: MealSlot;
  recipeId: string;
  servings: number; // portions à préparer (= taille du foyer)
}

export interface WeekPlan {
  meals: PlannedMeal[];
  estimatedCostChf: number;
}

// Un article agrégé de la liste de courses.
export interface ShoppingItem {
  productId: string;
  name: string;
  category: string;
  unit: Unit;
  neededQty: number; // quantité totale nécessaire (unité du produit)
  packs: number; // nombre de conditionnements à acheter
  packSize: number;
  availableAt: ChainId[];
}

export interface ShoppingList {
  items: ShoppingItem[];
}

// Coût d'un panier dans une enseigne donnée.
export interface BasketQuote {
  chain: ChainId;
  chainName: string;
  // Articles couverts par cette enseigne.
  coveredItems: number;
  totalItems: number;
  // Articles manquants (non vendus par l'enseigne).
  missing: string[];
  subtotalChf: number;
}

export interface StoreScenario {
  type: "magasin";
  primary: BasketQuote; // panier dans l'enseigne la moins chère
  // Répartition multi-magasins pour maximiser l'économie.
  split?: {
    assignments: { chain: ChainId; chainName: string; items: string[]; subtotalChf: number }[];
    totalChf: number;
    storesToVisit: number;
  };
}

export interface DeliveryScenario {
  type: "livraison";
  provider: string;
  chain: ChainId;
  chainName: string;
  subtotalChf: number;
  deliveryFeeChf: number;
  totalChf: number;
  freeThresholdChf: number | null;
  minOrderChf: number;
  meetsMinOrder: boolean;
  nextDeliveryDay: Weekday;
  leadTimeDays: number;
  amountToFreeChf: number | null; // combien ajouter pour la livraison gratuite
}

export interface BestTimeTip {
  title: string;
  detail: string;
  when: string; // ex. "Mardi matin"
  savingHint?: string;
}

export interface OptimizationResult {
  store: StoreScenario;
  delivery: DeliveryScenario | null;
  cheapestTotalChf: number;
  recommendation: "magasin" | "livraison";
  reasoning: string;
  bestTimeTips: BestTimeTip[];
}
