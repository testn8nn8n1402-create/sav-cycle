/** Header utilities shared by the auto-mapping, the preview and the mapping presets. */

/** "N° de suivi" → "n de suivi", "total_shipping_tax_incl" → "total shipping tax incl". */
export function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

const PERSONAL_TOKENS = new Set([
  'email', 'mail', 'courriel', 'phone', 'telephone', 'tel', 'mobile', 'portable', 'handy', 'telefon',
  'address', 'address1', 'address2', 'adresse', 'street', 'rue', 'strasse', 'city', 'ville', 'ort', 'zip',
  'postal', 'postcode', 'npa', 'plz', 'province', 'country', 'pays', 'firstname', 'lastname', 'prenom', 'nom',
  'vorname', 'nachname', 'recipient', 'destinataire', 'empfanger', 'empfaenger', 'birthday', 'naissance',
  'iban', 'note', 'notes', 'comment', 'comments', 'commentaire', 'message', 'employee', 'ip',
]);
const NAME_QUALIFIERS = new Set(['billing', 'shipping', 'customer', 'client', 'first', 'last', 'full', 'contact', 'buyer', 'kunde', 'kunden']);
/** Words showing that a "name" column describes a product, a carrier, a tax… not a person. */
const NON_PERSONAL_QUALIFIERS = new Set([
  'produit', 'product', 'article', 'item', 'lineitem', 'sku', 'transporteur', 'carrier', 'service', 'prestation',
  'boutique', 'shop', 'store', 'methode', 'method', 'fichier', 'file', 'tax', 'taxe', 'discount', 'remise',
]);
const ALWAYS_PERSONAL = new Set(['email', 'mail', 'courriel', 'phone', 'telephone', 'address', 'adresse', 'street', 'rue']);
const REFERENCE_WORDS = new Set(['reference', 'ref', 'referenz', 'number', 'numero', 'no', 'nr']);

/**
 * Heuristic used to mask probable personal data in previews and to never suggest such
 * columns for a field. Shopify's "Name" (the order number) is deliberately not matched,
 * nor are carrier "customer reference" columns (they hold the merchant's order reference).
 */
export function isLikelyPersonalDataColumn(header: string): boolean {
  const tokens = normalizeHeader(header).split(' ');
  const has = (set: ReadonlySet<string>) => tokens.some((token) => set.has(token));
  if (has(NON_PERSONAL_QUALIFIERS) && !has(ALWAYS_PERSONAL)) return false;
  if (has(PERSONAL_TOKENS)) return true;
  if (tokens.includes('name') && has(NAME_QUALIFIERS)) return true;
  if ((tokens.includes('customer') || tokens.includes('client') || tokens.includes('kunde')) && !has(REFERENCE_WORDS)) {
    return true;
  }
  return false;
}

export type TaxBasisHint = 'net' | 'gross';

/** Reads "HT", "excl. VAT", "net" / "TTC", "incl.", "gross" in a header. */
export function detectTaxBasisHint(header: string): TaxBasisHint | null {
  const h = ` ${normalizeHeader(header)} `;
  if (/ (ht|hors taxes?|hors tva|sans tva|excl|exkl|excluding|net|netto|nett|ohne mwst|before tax|pre tax) /.test(h)) {
    return 'net';
  }
  if (/ (ttc|toutes taxes comprises|incl|inkl|including|gross|brut|brutto|mit mwst|tva incluse|after tax) /.test(h)) {
    return 'gross';
  }
  return null;
}

/** Stable signature of a set of headers (FNV-1a), used to remember a mapping on this device. */
export function headerSignature(headers: readonly string[]): string {
  const canonical = headers.map(normalizeHeader).join('|');
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${headers.length}-${hash.toString(16).padStart(8, '0')}`;
}
