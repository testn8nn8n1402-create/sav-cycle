#!/usr/bin/env node
/**
 * ============================================================================
 * refresh-prices.mjs — Récupère de VRAIS prix et écrit src/lib/data/priceSnapshot.ts
 * ============================================================================
 *
 * ⚠️  À LANCER SUR UN SERVEUR / EN LOCAL (réseau ouvert), PAS dans le sandbox
 *     Claude (qui bloque migros.ch, coop.ch, etc.).
 *
 *     node scripts/refresh-prices.mjs
 *     # puis commit du fichier priceSnapshot.ts régénéré, ou cron hebdo.
 *
 * PRINCIPE (sans API payante) :
 *
 *   1. Migros / Coop : leurs boutiques en ligne chargent les prix depuis des
 *      endpoints JSON internes. On appelle les mêmes → prix structurés.
 *      → Ouvre migros.ch / coop.ch, onglet "Réseau" (F12), cherche la requête
 *        qui renvoie les produits en JSON, copie son URL ici. (Ça bouge dans le
 *        temps : c'est la partie à maintenir.)
 *
 *   2. Aldi / Lidl : pas de catalogue complet en ligne, mais des PROSPECTUS
 *      hebdo (PDF / images). Une IA de vision OPEN SOURCE (ex. Llama-Vision ou
 *      Qwen-VL via Ollama, en local, gratuit) lit le prospectus et en extrait
 *      { nom, prix }. C'est le "l'IA va chercher" — elle LIT, le fetch reste
 *      une requête HTTP classique.
 *
 *   3. Normalisation : chaque article scrapé ("Barilla Spaghetti 500g 1.95")
 *      est rattaché à un de NOS produits génériques ("pasta"). Une IA (même
 *      locale) fait ce matching bien mieux que des règles.
 *
 *   4. On écrit le snapshot { productId: { enseigne: prixCHF } }. L'app
 *      l'utilise automatiquement (voir engine/pricing.ts).
 *
 * Respecte les CGU des sites (pas de scraping massif/agressif) et mets un
 * délai entre les requêtes.
 * ============================================================================
 */

import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "..", "src", "lib", "data", "priceSnapshot.ts");

// Nos produits de référence (id + libellé) — sert à la normalisation.
// En vrai, importe-les depuis products.ts ; ici on garde le script autonome.
const OUR_PRODUCTS = [
  { id: "pasta", label: "Pâtes 500 g" },
  { id: "rice", label: "Riz 1 kg" },
  { id: "milk", label: "Lait 1 L" },
  // … (compléter / importer depuis products.ts)
];

// ---------------------------------------------------------------------------
// 1) Sources de prix — À IMPLÉMENTER. Chacune renvoie:
//    [{ name: "libellé du magasin", priceChf: number }]
// ---------------------------------------------------------------------------

async function fetchMigros() {
  // TODO: appeler l'endpoint JSON du shop Migros (repéré via l'onglet Réseau)
  //   const res = await fetch(MIGROS_JSON_URL, { headers: {...} });
  //   const data = await res.json();
  //   return data.products.map(p => ({ name: p.name, priceChf: p.price }));
  return [];
}

async function fetchCoop() {
  // TODO: idem pour coop.ch
  return [];
}

async function fetchDiscounterFlyer(/* pdfOrImageUrl */) {
  // TODO: télécharger le prospectus hebdo (PDF/image), puis extractFromFlyer()
  return [];
}

// ---------------------------------------------------------------------------
// 2) IA open source locale (Ollama) — vision (prospectus) + normalisation.
//    Gratuit, tourne sur ta machine. `ollama serve` + un modèle tiré au
//    préalable (ex. `ollama pull qwen2.5-vl` / `ollama pull llama3.1`).
// ---------------------------------------------------------------------------

const OLLAMA = process.env.OLLAMA_URL || "http://localhost:11434";

async function askOllama(model, prompt, imagesBase64 = []) {
  const res = await fetch(`${OLLAMA}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt, images: imagesBase64, stream: false, format: "json" }),
  });
  if (!res.ok) throw new Error(`Ollama ${res.status}`);
  const data = await res.json();
  return data.response;
}

// Lit un prospectus (image) → liste { name, priceChf }.
async function extractFromFlyer(imageBase64) {
  const out = await askOllama(
    "qwen2.5-vl",
    'Extrais les produits alimentaires et leurs prix de ce prospectus suisse. ' +
      'Réponds en JSON: {"items":[{"name":"...","priceChf":0.0}]}.',
    [imageBase64],
  );
  try {
    return JSON.parse(out).items ?? [];
  } catch {
    return [];
  }
}

// Rattache un article scrapé à l'un de NOS productId (ou null).
async function matchToProductId(scrapedName) {
  const list = OUR_PRODUCTS.map((p) => `${p.id} = ${p.label}`).join("\n");
  const out = await askOllama(
    "llama3.1",
    `Voici mes produits génériques:\n${list}\n\n` +
      `À quel id correspond "${scrapedName}" ? Réponds en JSON {"id":"..."} ou {"id":null}.`,
  );
  try {
    return JSON.parse(out).id ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 3) Pipeline
// ---------------------------------------------------------------------------

async function main() {
  const sources = {
    migros: await fetchMigros(),
    coop: await fetchCoop(),
    // aldi: await fetchDiscounterFlyer(ALDI_FLYER_URL),
    // lidl: await fetchDiscounterFlyer(LIDL_FLYER_URL),
  };

  /** @type {Record<string, Record<string, number>>} */
  const snapshot = {};
  for (const [chain, items] of Object.entries(sources)) {
    for (const item of items) {
      const id = await matchToProductId(item.name); // IA de normalisation
      if (!id) continue;
      snapshot[id] ??= {};
      // On garde le prix le plus bas vu pour ce produit dans cette enseigne.
      snapshot[id][chain] = Math.min(snapshot[id][chain] ?? Infinity, item.priceChf);
    }
  }

  const count = Object.keys(snapshot).length;
  const file =
    `import type { ChainId } from "@/lib/types";\n\n` +
    `// Généré par scripts/refresh-prices.mjs — ${new Date().toISOString()}\n` +
    `export type PriceSnapshot = Partial<Record<string, Partial<Record<ChainId, number>>>>;\n\n` +
    `export const PRICE_SNAPSHOT: PriceSnapshot = ${JSON.stringify(snapshot, null, 2)};\n\n` +
    `export const SNAPSHOT_META: { updatedAt: string | null; source: "demo" | "scrape" } = {\n` +
    `  updatedAt: ${JSON.stringify(new Date().toISOString())},\n  source: "scrape",\n};\n\n` +
    `export function hasRealPrices(): boolean {\n  return Object.keys(PRICE_SNAPSHOT).length > 0;\n}\n`;

  await writeFile(OUT, file, "utf8");
  console.log(`Snapshot écrit : ${count} produits → ${OUT}`);
  if (count === 0) {
    console.log("⚠️  Aucune source implémentée pour l'instant (fetchMigros/fetchCoop renvoient []).");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
