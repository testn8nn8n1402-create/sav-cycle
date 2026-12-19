import { parseDate } from './date';
import { unwrapSpreadsheetText } from './identifiers';

const TRUE_VALUES = new Set(['true', 'yes', 'oui', 'ja', 'si', '1', 'x', 'y', 'vrai', 'wahr']);
const CANCEL_WORDS = /(annul|cancel|storn|void|abgebrochen|abgesagt)/i;

/**
 * Interprets the optional "cancelled" column of an orders export. It works with:
 * - a date column such as Shopify "Cancelled at" (non-empty date → cancelled),
 * - a boolean column ("true", "oui", "1"…),
 * - a status column ("cancelled", "Annulé", "storniert"… → cancelled; "completed", "Livré" → not cancelled).
 */
export function isCancelledValue(raw: string): boolean {
  const s = unwrapSpreadsheetText(raw).trim();
  if (s === '') return false;
  if (TRUE_VALUES.has(s.toLowerCase())) return true;
  if (CANCEL_WORDS.test(s)) return true;
  return parseDate(s, 'dmy').kind === 'ok';
}
