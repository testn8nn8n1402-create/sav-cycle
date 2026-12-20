import { useMemo, useState } from 'react';
import { fileCurrencies, type CarrierFile, type FileKind, type OrdersFile } from '../../app/files';
import { Notice, RadioCards, TABLE, TextInput } from '../../components/ui';
import { formatBasisPoints, parseRateToBasisPoints } from '../../domain/money';
import type { AnalysisSettings, MultiRowMode, TaxBasis, TaxSideSettings } from '../../domain/types';
import { useI18n } from '../../i18n';

function sideRate(side: TaxSideSettings, currency: string | null): number | null {
  if (currency === null) return side.defaultRateBp;
  return side.rateOverrides.find((override) => override.currency === currency)?.rateBp ?? null;
}

function withRate(side: TaxSideSettings, currency: string | null, rateBp: number | null): TaxSideSettings {
  if (currency === null) return { ...side, defaultRateBp: rateBp };
  const others = side.rateOverrides.filter((override) => override.currency !== currency);
  const rateOverrides = rateBp === null ? others : [...others, { currency, rateBp }].sort((a, b) => a.currency.localeCompare(b.currency));
  return { ...side, rateOverrides };
}

function RateInput({ value, onCommit, label, placeholder, disabled }: { value: number | null; onCommit: (rateBp: number | null) => void; label: string; placeholder?: string; disabled?: boolean }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(value === null ? '' : formatBasisPoints(value));
  const invalid = draft.trim() !== '' && parseRateToBasisPoints(draft) === null;
  if (disabled) return <span className="block py-2 text-right text-slate-400">{t.common.none}</span>;
  return (
    <div>
      <div className="relative ml-auto w-28">
        <TextInput
          value={draft}
          inputMode="decimal"
          aria-label={label}
          placeholder={placeholder}
          invalid={invalid}
          className="pr-7 text-right tabular-nums"
          onChange={(event) => {
            const text = event.target.value;
            setDraft(text);
            if (text.trim() === '') onCommit(null);
            else {
              const rateBp = parseRateToBasisPoints(text);
              if (rateBp !== null) onCommit(rateBp);
            }
          }}
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-slate-500">%</span>
      </div>
      {invalid && <p className="mt-1 text-right text-xs font-medium text-red-700">{t.import.rateInvalid}</p>}
    </div>
  );
}

interface TaxSettingsPanelProps {
  orders: OrdersFile | null;
  carrier: CarrierFile | null;
  settings: AnalysisSettings;
  onChange: (settings: AnalysisSettings, basisTouched?: FileKind) => void;
}

/** Tax basis of each file, comparison basis, VAT rates and multi-row reading mode. */
export function TaxSettingsPanel({ orders, carrier, settings, onChange }: TaxSettingsPanelProps) {
  const { t } = useI18n();
  const { tax } = settings;

  const currencies = useMemo(() => {
    const all = new Set<string>();
    if (orders) for (const code of fileCurrencies(orders)) all.add(code);
    if (carrier) for (const code of fileCurrencies(carrier)) all.add(code);
    return [...all].sort();
  }, [orders, carrier]);

  const basisOptions = [
    { value: 'gross' as const, label: t.import.basisGross },
    { value: 'net' as const, label: t.import.basisNet },
    { value: 'unknown' as const, label: t.import.basisUnknown },
  ];
  const hintText = (kind: FileKind) => {
    const hint = (kind === 'orders' ? orders : carrier)?.detected.taxBasisHint;
    if (!hint) return undefined;
    return t.import.basisHint(hint === 'net' ? t.dashboard.basisNet : t.dashboard.basisGross);
  };
  const setBasis = (kind: FileKind, basis: TaxBasis) =>
    onChange({ ...settings, tax: { ...tax, [kind]: { ...tax[kind], basis } } }, kind);
  const setRate = (kind: FileKind, currency: string | null, rateBp: number | null) =>
    onChange({ ...settings, tax: { ...tax, [kind]: withRate(tax[kind], currency, rateBp) } });

  const needsRates = (kind: FileKind) => tax[kind].basis !== 'unknown' && tax[kind].basis !== tax.comparisonBasis;
  const showRates = needsRates('orders') || needsRates('carrier');
  const unknownBasis = (orders && tax.orders.basis === 'unknown') || (carrier && tax.carrier.basis === 'unknown');

  return (
    <div className="space-y-6">
      <div className="space-y-5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{t.import.taxTitle}</h3>
          <p className="mt-1 text-xs text-slate-500">{t.import.taxNoVat}</p>
        </div>
        {orders && (
          <RadioCards name="orders-basis" legend={t.import.ordersBasis} hint={hintText('orders')} options={basisOptions} value={tax.orders.basis} onChange={(basis) => setBasis('orders', basis)} />
        )}
        {carrier && (
          <RadioCards name="carrier-basis" legend={t.import.carrierBasis} hint={hintText('carrier')} options={basisOptions} value={tax.carrier.basis} onChange={(basis) => setBasis('carrier', basis)} />
        )}
        {unknownBasis && <Notice tone="warning">{t.import.taxNote}</Notice>}
        <RadioCards
          name="comparison-basis"
          legend={t.import.comparison}
          columns={2}
          options={[
            { value: 'net', label: t.import.comparisonNet },
            { value: 'gross', label: t.import.comparisonGross },
          ]}
          value={tax.comparisonBasis}
          onChange={(comparisonBasis) => onChange({ ...settings, tax: { ...tax, comparisonBasis } })}
        />
      </div>

      {showRates && (
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{t.import.rates}</h3>
          <p className="mt-1 text-xs text-slate-500">{t.import.ratesHelp}</p>
          <div className="mt-3 max-w-xl overflow-x-auto rounded-lg border border-slate-200">
            <table className={TABLE.table}>
              <thead>
                <tr>
                  <th className={TABLE.th}>
                    <span className="sr-only">{t.import.rateColumn}</span>
                  </th>
                  <th className={TABLE.thNum}>{t.import.sideOrders}</th>
                  <th className={TABLE.thNum}>{t.import.sideCarrier}</th>
                </tr>
              </thead>
              <tbody>
                {[null, ...currencies].map((currency) => {
                  const label = currency === null ? t.import.defaultRate : t.import.rateFor(currency);
                  return (
                    <tr key={currency ?? '*'}>
                      <th scope="row" className={`${TABLE.td} font-medium`}>
                        {label}
                      </th>
                      {(['orders', 'carrier'] as const).map((kind) => {
                        const fallback = tax[kind].defaultRateBp;
                        return (
                          <td key={kind} className={TABLE.td}>
                            <RateInput
                              label={`${label} · ${kind === 'orders' ? t.import.sideOrders : t.import.sideCarrier}`}
                              value={sideRate(tax[kind], currency)}
                              placeholder={currency !== null && fallback !== null ? formatBasisPoints(fallback) : undefined}
                              disabled={!needsRates(kind)}
                              onCommit={(rateBp) => setRate(kind, currency, rateBp)}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {orders && (
        <RadioCards<MultiRowMode>
          name="multi-row"
          legend={t.import.multiRow}
          columns={2}
          options={[
            { value: 'orderLevel', label: t.import.multiRowOrder },
            { value: 'sumLines', label: t.import.multiRowSum },
          ]}
          value={settings.multiRowMode}
          onChange={(multiRowMode) => onChange({ ...settings, multiRowMode })}
        />
      )}
    </div>
  );
}
