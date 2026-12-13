import type {
  ShoppingList,
  ChainId,
  BasketQuote,
  StoreScenario,
  DeliveryScenario,
  OptimizationResult,
  BestTimeTip,
  Profile,
  Weekday,
} from "@/lib/types";
import { WEEKDAYS } from "@/lib/types";
import { CHAINS, ALL_CHAINS, DELIVERY_CHAINS } from "@/lib/data/chains";
import { getProduct } from "@/lib/data/products";
import { packPrice, round2 } from "@/lib/engine/pricing";

// --- Devis d'un panier dans une enseigne ----------------------------------
export function quoteBasket(list: ShoppingList, chain: ChainId): BasketQuote {
  let subtotal = 0;
  let covered = 0;
  const missing: string[] = [];
  for (const item of list.items) {
    const prod = getProduct(item.productId);
    if (prod.availableAt.includes(chain)) {
      subtotal += packPrice(prod, chain) * item.packs;
      covered++;
    } else {
      missing.push(item.name);
    }
  }
  return {
    chain,
    chainName: CHAINS[chain].name,
    coveredItems: covered,
    totalItems: list.items.length,
    missing,
    subtotalChf: round2(subtotal),
  };
}

// --- Scénario magasin : meilleur magasin unique + répartition multi-magasins
export function buildStoreScenario(list: ShoppingList): StoreScenario {
  const quotes = ALL_CHAINS.map((c) => quoteBasket(list, c.id));

  // Magasin unique : on privilégie la couverture complète, puis le prix.
  const fullCoverage = quotes.filter((q) => q.missing.length === 0);
  const pool = fullCoverage.length > 0 ? fullCoverage : quotes;
  const primary = [...pool].sort((a, b) => {
    const cov = b.coveredItems - a.coveredItems;
    return cov !== 0 ? cov : a.subtotalChf - b.subtotalChf;
  })[0];

  // Répartition multi-magasins : chaque article dans l'enseigne la moins chère
  // qui le propose.
  const byChain = new Map<ChainId, { items: string[]; subtotal: number }>();
  for (const item of list.items) {
    const prod = getProduct(item.productId);
    let best: { chain: ChainId; price: number } | null = null;
    for (const c of prod.availableAt) {
      const price = packPrice(prod, c) * item.packs;
      if (!best || price < best.price) best = { chain: c, price };
    }
    if (!best) continue;
    const bucket = byChain.get(best.chain) ?? { items: [], subtotal: 0 };
    bucket.items.push(item.name);
    bucket.subtotal += best.price;
    byChain.set(best.chain, bucket);
  }

  const assignments = [...byChain.entries()]
    .map(([chain, b]) => ({
      chain,
      chainName: CHAINS[chain].name,
      items: b.items,
      subtotalChf: round2(b.subtotal),
    }))
    .sort((a, b) => b.subtotalChf - a.subtotalChf);

  const splitTotal = round2(assignments.reduce((s, a) => s + a.subtotalChf, 0));

  return {
    type: "magasin",
    primary,
    split: {
      assignments,
      totalChf: splitTotal,
      storesToVisit: assignments.length,
    },
  };
}

// --- Jour de livraison ------------------------------------------------------
function weekdayIndex(day: Weekday): number {
  return WEEKDAYS.indexOf(day);
}

// Premier jour de livraison possible au plus tôt (jour de commande + délai),
// en respectant les jours de livraison de l'enseigne.
export function nextDeliveryDay(
  orderDay: Weekday,
  leadTimeDays: number,
  deliveryDays: Weekday[],
): Weekday {
  const start = weekdayIndex(orderDay) + leadTimeDays;
  for (let offset = 0; offset < 7; offset++) {
    const idx = (start + offset) % 7;
    const day = WEEKDAYS[idx];
    if (deliveryDays.includes(day)) return day;
  }
  return deliveryDays[0] ?? orderDay;
}

// --- Scénario livraison : meilleure enseigne qui livre + frais -------------
export function buildDeliveryScenario(
  list: ShoppingList,
  orderDay: Weekday,
): DeliveryScenario | null {
  let best: DeliveryScenario | null = null;

  for (const chain of DELIVERY_CHAINS) {
    const d = chain.delivery!;
    const quote = quoteBasket(list, chain.id);
    // On ne propose la livraison que si l'enseigne couvre toute la liste.
    if (quote.missing.length > 0) continue;

    const subtotal = quote.subtotalChf;
    const isFree = d.freeThresholdChf !== null && subtotal >= d.freeThresholdChf;
    const fee = isFree ? 0 : d.flatFeeChf;
    const total = round2(subtotal + fee);
    const scenario: DeliveryScenario = {
      type: "livraison",
      provider: d.provider,
      chain: chain.id,
      chainName: chain.name,
      subtotalChf: subtotal,
      deliveryFeeChf: round2(fee),
      totalChf: total,
      freeThresholdChf: d.freeThresholdChf,
      minOrderChf: d.minOrderChf,
      meetsMinOrder: subtotal >= d.minOrderChf,
      nextDeliveryDay: nextDeliveryDay(orderDay, d.leadTimeDays, d.deliveryDays),
      leadTimeDays: d.leadTimeDays,
      amountToFreeChf:
        d.freeThresholdChf !== null && subtotal < d.freeThresholdChf
          ? round2(d.freeThresholdChf - subtotal)
          : null,
    };
    if (!best || scenario.totalChf < best.totalChf) best = scenario;
  }

  return best;
}

// --- Meilleur moment pour faire les courses (contexte suisse) --------------
export function bestTimeTips(profile: Profile): BestTimeTip[] {
  const tips: BestTimeTip[] = [
    {
      title: "Profite du cycle des Aktions",
      detail:
        "Chez Migros et Coop, les nouvelles promotions hebdomadaires démarrent le mardi. Caler ses gros achats en début de semaine permet d'attraper les meilleures offres avant qu'elles ne partent.",
      when: "Mardi",
      savingHint: "Jusqu'à -30 % sur les produits en Aktion",
    },
    {
      title: "Démarques de fin de journée",
      detail:
        "Les magasins soldent les produits frais à date courte (viande, pain, salades) en fin d'après-midi, surtout le samedi avant la fermeture dominicale.",
      when: "Samedi 16h–18h",
      savingHint: "-25 % à -50 % sur les frais à écouler",
    },
    {
      title: "Évite l'affluence du samedi midi",
      detail:
        "Le samedi 10h–12h est le pic de fréquentation. Un passage en semaine le matin, ou en soirée, est plus calme et laisse plus de stock en Aktion.",
      when: "Préfère la semaine",
    },
    {
      title: "Basiques chez les discounters",
      detail:
        "Riz, pâtes, conserves, œufs, produits laitiers de base : nettement moins chers chez Denner, Aldi et Lidl. Garde Migros/Coop pour le frais spécifique.",
      when: "À chaque gros réassort",
      savingHint: "Panier de base ~20 % moins cher",
    },
    {
      title: "Marques premier prix",
      detail:
        "M-Budget (Migros) et Prix Garantie (Coop) coûtent 20–40 % de moins que les marques classiques pour une qualité très correcte sur les basiques.",
      when: "Toujours",
      savingHint: "-20 % à -40 %",
    },
    {
      title: "Anti-gaspi : Too Good To Go",
      detail:
        "Boulangeries et supermarchés y vendent leurs invendus du soir à prix cassés. Idéal pour compléter un repas à petit budget.",
      when: "En fin de journée",
      savingHint: "Paniers surprise à ~CHF 4–6",
    },
  ];

  // Petite personnalisation selon le jour de courses choisi.
  const day = profile.shoppingDay;
  if (day === "lundi") {
    tips.unshift({
      title: "Tu fais les courses le lundi",
      detail:
        "Les Aktions du mardi ne sont pas encore actives. Si tu peux décaler d'un jour, tu gagnes l'accès aux nouvelles promos.",
      when: "Lundi",
    });
  } else if (day === "samedi" || day === "dimanche") {
    tips.unshift({
      title: `Tu fais les courses le ${day}`,
      detail:
        day === "dimanche"
          ? "La plupart des magasins sont fermés le dimanche en Suisse (hors gares/stations). Prévois le samedi, ou mise sur la livraison programmée."
          : "Bon timing pour les démarques de fin de journée, mais viens plutôt l'après-midi pour éviter la foule du matin.",
      when: day === "dimanche" ? "⚠️ Magasins fermés" : "Samedi après-midi",
    });
  }

  return tips;
}

// --- Synthèse : recommandation magasin vs livraison ------------------------
export function optimize(list: ShoppingList, profile: Profile): OptimizationResult {
  const store = buildStoreScenario(list);
  const delivery = buildDeliveryScenario(list, profile.shoppingDay);

  const storeBest = store.primary.subtotalChf;
  const deliveryBest = delivery?.totalChf ?? Infinity;

  let recommendation: "magasin" | "livraison";
  let reasoning: string;

  if (profile.deliveryPreference === "magasin") {
    recommendation = "magasin";
    reasoning = `Tu préfères le magasin. Le moins cher en un seul passage : ${store.primary.chainName} à CHF ${storeBest.toFixed(
      2,
    )}. En te répartissant sur ${store.split?.storesToVisit ?? 1} enseignes tu descends à CHF ${(store.split?.totalChf ?? storeBest).toFixed(
      2,
    )}.`;
  } else if (profile.deliveryPreference === "livraison") {
    recommendation = delivery ? "livraison" : "magasin";
    reasoning = delivery
      ? `Tu préfères la livraison. ${delivery.provider} livre pour CHF ${delivery.totalChf.toFixed(
          2,
        )} (dont CHF ${delivery.deliveryFeeChf.toFixed(2)} de frais), réception ${delivery.nextDeliveryDay}.`
      : "Aucune enseigne ne couvre toute ta liste en livraison ; passe en magasin.";
  } else {
    // peu importe → le moins cher, mais on signale le compromis temps/frais.
    if (deliveryBest < storeBest) {
      recommendation = "livraison";
      reasoning = `La livraison (${delivery!.provider}, CHF ${deliveryBest.toFixed(
        2,
      )}) revient moins cher que le magasin le moins cher (CHF ${storeBest.toFixed(2)}).`;
    } else {
      recommendation = "magasin";
      const diff = delivery ? deliveryBest - storeBest : null;
      reasoning = `Le magasin (${store.primary.chainName}, CHF ${storeBest.toFixed(2)}) est le plus économique${
        diff !== null ? ` — la livraison coûterait CHF ${diff.toFixed(2)} de plus, surtout à cause des frais de port` : ""
      }.`;
    }
  }

  const cheapestTotalChf = Math.min(storeBest, store.split?.totalChf ?? Infinity, deliveryBest);

  return {
    store,
    delivery,
    cheapestTotalChf: round2(cheapestTotalChf),
    recommendation,
    reasoning,
    bestTimeTips: bestTimeTips(profile),
  };
}
