/**
 * Classification of carrier invoice lines from their free-text label.
 *
 * - base       : freight / postage for the parcel itself
 * - fuel       : fuel or energy surcharge
 * - surcharge  : any other supplement (remote area, address correction, oversize, Saturday, insurance…)
 * - return     : return label / return shipment
 * - duties     : customs duties and import taxes advanced by the carrier (not a shipping cost)
 * - vat        : a VAT line listed as a separate invoice line (handled by the tax settings, not a cost)
 * - unclassified : no label, or a label that matches no rule (still counted as a shipping cost)
 *
 * Only duties and vat lines are excluded from the shipping cost comparison.
 */
export type ChargeCategory = 'base' | 'fuel' | 'surcharge' | 'return' | 'duties' | 'vat' | 'unclassified';

export const CHARGE_CATEGORIES: readonly ChargeCategory[] = [
  'base',
  'fuel',
  'surcharge',
  'return',
  'unclassified',
  'duties',
  'vat',
];

/** Categories that are part of the shipping cost compared with what customers paid. */
export function isShippingCostCategory(category: ChargeCategory): boolean {
  return category !== 'duties' && category !== 'vat';
}

function normalizeLabel(label: string): string {
  return label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim();
}

const IMPORT_WORDS = /\b(import|importation|einfuhr|einfuhrumsatzsteuer|eust|douane|customs|zoll)\b/;

const RULES: ReadonlyArray<{ category: ChargeCategory; pattern: RegExp }> = [
  // A plain VAT line, e.g. "TVA 8.1%", "VAT", "MwSt." — but not "import VAT".
  { category: 'vat', pattern: /^(tva|vat|mwst|mehrwertsteuer|ust|iva|taxe sur la valeur ajoutee)\b/ },
  {
    category: 'duties',
    pattern:
      /\b(droits?( de douane| et taxes)?|duty|duties|zoll(gebuhr|gebuhren)?|einfuhrumsatzsteuer|eust|import (vat|tax|taxes)|tva (a l )?import(ation)?|taxes? (a l )?import(ation)?)\b/,
  },
  // Compounds count too: "Treibstoffzuschlag", "Energiezuschlag".
  { category: 'fuel', pattern: /\b\w*(carburant|fuel|gazole|gasoil|diesel|treibstoff|kraftstoff|energie|energy)\w*\b/ },
  { category: 'return', pattern: /\b(retours?|returns?|rucksendung(en)?|retoure(n)?|ruckversand|rucksend)\b/ },
  // Product variants, not options: "Colissimo Domicile avec signature / sans signature".
  { category: 'base', pattern: /\b(avec|sans) signature\b/ },
  {
    // Words that always denote a supplement, whatever else the label says.
    category: 'surcharge',
    pattern:
      /\b(supplements?|surcharges?|\w*zuschlag\w*|declared value|valeur declaree|wertangabe|delivery area|extended area|samstag\w*|maut\w*|correction|adresse|address|eloigne(e)?|remote|zone|residentiel(le)?|residential|hors gabarit|oversize|sperrgut|encombrant|samedi|saturday|samstag|assurance|insurance|versicherung|signature|remboursement|cod|nachnahme|peak|haute saison|manutention|handling|stockage|storage|enlevement|pickup|abholung|dedouanement|clearance|verzollung|tentative|redelivery|relivraison|poids|weight|reweigh)\b/,
  },
  // "Frais de port", "frais d'expédition"… are the base postage, not a supplement.
  { category: 'base', pattern: /\bfrais (de |d )?(port|expedition|envoi|livraison|transport|colis)\b/ },
  { category: 'surcharge', pattern: /\b(frais|fee|fees|gebuhr|gebuhren)\b/ },
  {
    category: 'base',
    pattern:
      /\b(fret|freight|base|transport|transportation|affranchissement|port|postage|shipping|expedition|envoi|livraison|versand|porto|tarif|colis|colissimo|chronopost|chrono|relais|relay|domicile|paket|postpac|parcel|package|lettre|courrier|mail|express|standard|classic|economy|eco|ground|home delivery|overnight|2day|first class|prioritaire|priority|international|national|grundpreis|grundtaxe|grundgebuhr)\b/,
  },
];

export function classifyCharge(label: string | null | undefined): ChargeCategory {
  if (!label) return 'unclassified';
  const s = normalizeLabel(label);
  if (s === '') return 'unclassified';
  for (const rule of RULES) {
    if (rule.category === 'vat' && IMPORT_WORDS.test(s)) continue;
    if (rule.pattern.test(s)) return rule.category;
  }
  return 'unclassified';
}
