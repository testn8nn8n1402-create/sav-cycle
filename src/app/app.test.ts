import { describe, expect, it } from 'vitest';
import { createFormatter } from '../i18n/format';
import { parseUserAmount } from './amount-input';
import { prepareDemo } from './demo';
import { parseCsvText } from '../domain/csv/parse';
import { createCarrierFile, createOrdersFile, currencyOrigin, fileCurrencies, type FileSource } from './files';
import { appReducer, type AppState } from './state';

/** Fresh application state, as after "Nouvelle analyse". */
const emptyState = (): AppState => appReducer({ rememberMappings: false } as AppState, { type: 'reset' });

/** A CSV file as the import page reads it. */
function source(fileName: string, csv: string): FileSource {
  const parsed = parseCsvText(csv);
  if (!parsed.ok) throw new Error(parsed.error);
  return { fileName, size: csv.length, encoding: 'utf-8', table: parsed.table };
}

describe('parseUserAmount', () => {
  it('accepts the usual ways of typing an amount', () => {
    expect(parseUserAmount('9.90')).toBe(990);
    expect(parseUserAmount('9,90')).toBe(990);
    expect(parseUserAmount(' 12.5 ')).toBe(1250);
    expect(parseUserAmount("1'000.00")).toBe(100000);
    expect(parseUserAmount('1 000')).toBe(100000);
    expect(parseUserAmount('0')).toBe(0);
  });

  it('rejects anything that is not a plain non-negative amount', () => {
    for (const text of ['', '-1', '1.234', 'abc', '1e3', '12345678', '9.90 CHF', '1.2.3']) {
      expect(parseUserAmount(text), text).toBeNull();
    }
  });
});

describe('formatter', () => {
  const fr = createFormatter('fr');
  const en = createFormatter('en');

  it('writes a difference of rates in percentage points', () => {
    expect(fr.pointsDiff(0.368 - 0.537)).toBe('−16,9\u00a0pts');
    expect(en.pointsDiff(0.032)).toBe('+3.2\u00a0pp');
    expect(fr.pointsDiff(0)).toBe('0\u00a0pts');
  });

  it('uses the typographic minus sign for negative amounts', () => {
    for (const text of [fr.money(-450, 'CHF'), en.money(-450, 'EUR'), fr.compactMoney(-120000, 'CHF'), fr.percent(-0.1), fr.amount(-5)]) {
      expect(text, text).toContain('\u2212');
      expect(text, text).not.toContain('-');
    }
    expect(fr.signedMoney(739, 'CHF').startsWith('+')).toBe(true);
    expect(fr.signedMoney(-739, 'CHF').startsWith('\u2212')).toBe(true);
    expect(fr.money(null, 'CHF')).toBe('—');
  });
});

describe('demo prepared in the browser', () => {
  const demo = prepareDemo();

  it('goes through the same parser, automatic mapping and engine as a manual import', () => {
    const chf = demo.result.currencies.find((summary) => summary.currency === 'CHF');
    const eur = demo.result.currencies.find((summary) => summary.currency === 'EUR');
    expect(demo.result.orders.length).toBe(180);
    expect(chf?.orders).toEqual({ total: 146, confirmed: 116, review: 9, unmatched: 20, excluded: 1 });
    expect(chf?.confirmed.charged).toBe(69370);
    expect(chf?.confirmed.cost).toBe(129236);
    expect(chf?.confirmed.uncovered).toBe(61325);
    expect(chf?.confirmed.net).toBe(69370 - 129236);
    expect(eur?.confirmed.uncovered).toBe(22841);
  });

  it('lists the currencies of each file, including the default one for blank cells', () => {
    expect(fileCurrencies(demo.orders)).toEqual(['CHF', 'EUR']);
    expect(fileCurrencies(demo.carrier)).toEqual(['CHF', 'EUR']);
  });
});

describe('appReducer', () => {
  const demo = prepareDemo();

  it('loads the demo with its result and first currency', () => {
    const state = appReducer(emptyState(), { type: 'loadDemo', ...demo, anomalies: demo.dataset.anomalies });
    expect(state.result).toBe(demo.result);
    expect(state.stale).toBe(false);
    expect(state.demo?.anomalies.length).toBeGreaterThan(0);
    expect(state.currency).toBe('CHF');
    expect(state.basisTouched).toEqual({ orders: true, carrier: true });
  });

  it('marks the result stale when an input changes, and ends the demo when a file changes', () => {
    const loaded = appReducer(emptyState(), { type: 'loadDemo', ...demo, anomalies: demo.dataset.anomalies });
    const settingsChanged = appReducer(loaded, { type: 'setSettings', settings: { ...loaded.settings, multiRowMode: 'sumLines' } });
    expect(settingsChanged.stale).toBe(true);
    expect(settingsChanged.demo).not.toBeNull();
    const fileChanged = appReducer(loaded, { type: 'clearFile', kind: 'carrier' });
    expect(fileChanged.carrier).toBeNull();
    expect(fileChanged.stale).toBe(true);
    expect(fileChanged.demo).toBeNull();
    const rerun = appReducer(fileChanged, { type: 'setResult', result: demo.result });
    expect(rerun.stale).toBe(false);
  });

  it('pre-fills the tax basis from the amount header until the user chooses one', () => {
    let state = appReducer(emptyState(), { type: 'setCarrierFile', file: demo.carrier });
    // "Montant HT" → net; the orders file is not loaded yet.
    expect(state.settings.tax.carrier.basis).toBe('net');
    expect(state.settings.tax.orders.basis).toBe('unknown');
    state = appReducer(state, { type: 'setOrdersFile', file: demo.orders });
    // "Shipping" says nothing about VAT: the user has to answer.
    expect(state.settings.tax.orders.basis).toBe('unknown');
    const chosen = { ...state.settings, tax: { ...state.settings.tax, carrier: { ...state.settings.tax.carrier, basis: 'gross' as const } } };
    state = appReducer(state, { type: 'setSettings', settings: chosen, basisTouched: 'carrier' });
    state = appReducer(state, { type: 'setCarrierFile', file: demo.carrier });
    expect(state.settings.tax.carrier.basis).toBe('gross');
  });

  it('gives a carrier file without currency the currency of the orders file, never over a typed one', () => {
    const orders = createOrdersFile(source('orders.csv', 'Name,Currency,Shipping\n#1001,USD,7.95\n'), null);
    const carrier = createCarrierFile(source('fedex.csv', 'Reference,Charge Description,Net Charge Amount\n#1001,Postage,$9.12\n'), null);
    // Loaded first, the carrier file has no currency to go by: fallback, to confirm.
    let state = appReducer(emptyState(), { type: 'setCarrierFile', file: carrier });
    expect(state.carrier?.options.defaultCurrency).toBe('CHF');
    expect(currencyOrigin(state.carrier!, state.orders)).toBe('fallback');
    state = appReducer(state, { type: 'setOrdersFile', file: orders });
    expect(state.carrier?.options.defaultCurrency).toBe('USD');
    expect(currencyOrigin(state.carrier!, state.orders)).toBe('otherFile');
    expect(currencyOrigin(state.orders!, state.carrier)).toBe('file');
    // A currency typed by the user stays.
    state = appReducer(state, { type: 'setCarrierOptions', patch: { defaultCurrency: 'CAD' } });
    state = appReducer(state, { type: 'setOrdersMapping', mapping: { ...state.orders!.mapping } });
    expect(state.carrier?.options.defaultCurrency).toBe('CAD');
    expect(currencyOrigin(state.carrier!, state.orders)).toBe('user');
  });

  it('reads the currency of a file from its amounts or headers', () => {
    const swissPost = createCarrierFile(source('post.csv', 'Sendungsnummer;Referenz;Betrag CHF\n99.60.1;5001;9.70\n'), null);
    expect(swissPost.detected.currency).toBe('CHF');
    const colissimo = createCarrierFile(source('colissimo.csv', 'N° de colis;Montant\n6A1;6,95 €\n'), null);
    expect(colissimo.detected.currency).toBe('EUR');
    expect(colissimo.options.defaultCurrency).toBe('EUR');
  });

  it('keeps the chosen currency when it still exists after a new analysis', () => {
    const loaded = appReducer(emptyState(), { type: 'loadDemo', ...demo, anomalies: demo.dataset.anomalies });
    const eur = appReducer(loaded, { type: 'setCurrency', currency: 'EUR' });
    expect(appReducer(eur, { type: 'setResult', result: demo.result }).currency).toBe('EUR');
    const gone = appReducer({ ...eur, currency: 'USD' }, { type: 'setResult', result: demo.result });
    expect(gone.currency).toBe('CHF');
  });

  it('forgets files and results on reset but keeps the remember-mappings choice', () => {
    const loaded = appReducer({ ...emptyState(), rememberMappings: true }, { type: 'loadDemo', ...demo, anomalies: demo.dataset.anomalies });
    const reset = appReducer(loaded, { type: 'reset' });
    expect(reset.orders).toBeNull();
    expect(reset.carrier).toBeNull();
    expect(reset.result).toBeNull();
    expect(reset.demo).toBeNull();
    expect(reset.rememberMappings).toBe(true);
  });
});
