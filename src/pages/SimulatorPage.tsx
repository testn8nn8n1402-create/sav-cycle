import { useMemo, useState } from 'react';
import { useAppState, useCurrencySummary } from '../app/state';
import { SweepChart } from '../components/charts/charts';
import { CurrencySwitch } from '../components/CurrencySwitch';
import { EmptyState } from '../components/EmptyState';
import { Card, Checkbox, Field, Notice, PageHeader, RadioCards, TABLE, TextInput, cx } from '../components/ui';
import { simulate, simulationBase, thresholdSweep, type FeeRule, type ScenarioOutcome } from '../domain/simulator/simulate';
import { parseUserAmount } from '../app/amount-input';
import { useI18n } from '../i18n';

const plain = (minor: number) => (minor / 100).toFixed(2);

function mostFrequent(values: number[]): number | null {
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? null;
}

export function SimulatorPage() {
  const { t, f } = useI18n();
  const { state } = useAppState();
  const summary = useCurrencySummary();
  const { result } = state;
  const currency = summary?.currency ?? '';

  const base = useMemo(() => (result && currency ? simulationBase(result, currency) : []), [result, currency]);
  const defaults = useMemo(() => {
    const fee = mostFrequent(base.map((order) => order.chargedOriginal ?? 0).filter((value) => value > 0));
    const subtotal = median(base.map((order) => order.subtotal).filter((value): value is number => value !== null));
    return { fee: fee === null ? '' : plain(fee), threshold: subtotal === null ? '' : plain(Math.max(1000, Math.round(subtotal / 1000) * 1000)) };
  }, [base]);

  const [mode, setMode] = useState<'current' | 'flat'>('current');
  const [feeText, setFeeText] = useState<string | null>(null);
  const [thresholdOn, setThresholdOn] = useState(false);
  const [thresholdText, setThresholdText] = useState<string | null>(null);

  const feeValue = feeText ?? defaults.fee;
  const thresholdValue = thresholdText ?? defaults.threshold;
  const feeMinor = parseUserAmount(feeValue);
  const thresholdMinor = parseUserAmount(thresholdValue);
  const fee: FeeRule = mode === 'flat' && feeMinor !== null ? { mode: 'flat', amount: feeMinor } : { mode: 'current' };
  const threshold = thresholdOn && result?.capabilities.hasSubtotal ? thresholdMinor : null;

  // The fee rule object is rebuilt on each render: memoize on its content.
  const feeKey = fee.mode === 'flat' ? fee.amount : -1;
  const outcomes = useMemo(() => {
    if (!result || !currency) return null;
    return {
      current: simulate(result, currency, { fee: { mode: 'current' }, freeShippingThreshold: null }),
      simulated: simulate(result, currency, { fee, freeShippingThreshold: threshold }),
    };
  }, [result, currency, feeKey, threshold]); // eslint-disable-line react-hooks/exhaustive-deps

  const sweep = useMemo(
    () => (result && currency && result.capabilities.hasSubtotal ? thresholdSweep(result, currency, fee) : []),
    [result, currency, feeKey], // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (!result || !summary || !outcomes) {
    return (
      <div>
        <PageHeader title={t.simulator.title} />
        <EmptyState />
      </div>
    );
  }

  const ordersBasis = result.settings.tax.orders.basis === 'net' ? t.dashboard.basisNet : t.dashboard.basisGross;
  const comparisonBasis = result.settings.tax.comparisonBasis === 'net' ? t.dashboard.basisNet : t.dashboard.basisGross;
  const { current, simulated } = outcomes;
  type Row = { key: string; label: string; value: (outcome: ScenarioOutcome) => number | null; render: (value: number | null) => string; diff: (value: number) => string };
  const money = (value: number | null) => f.money(value, currency);
  const rows: Row[] = [
    { key: 'charged', label: t.simulator.rowCharged, value: (o) => o.charged, render: money, diff: (v) => f.signedMoney(v, currency) },
    { key: 'cost', label: t.simulator.rowCost, value: (o) => o.cost, render: money, diff: (v) => f.signedMoney(v, currency) },
    { key: 'uncovered', label: t.simulator.rowUncovered, value: (o) => o.uncovered, render: money, diff: (v) => f.signedMoney(v, currency) },
    { key: 'net', label: t.simulator.rowNet, value: (o) => o.net, render: (v) => f.signedMoney(v, currency), diff: (v) => f.signedMoney(v, currency) },
    {
      key: 'coverage',
      label: t.simulator.rowCoverage,
      value: (o) => o.coverageRate,
      render: (v) => f.percent(v),
      diff: (v) => f.pointsDiff(v),
    },
    { key: 'free', label: t.simulator.rowFree, value: (o) => o.freeShippingOrders, render: (v) => (v === null ? t.common.none : f.count(v)), diff: (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${f.count(Math.abs(v))}` },
  ];
  const feeLabel = fee.mode === 'flat' ? `${f.money(fee.amount, currency)} ${ordersBasis}` : t.simulator.feeCurrent;

  return (
    <div className="space-y-6">
      <PageHeader title={t.simulator.title} lead={t.simulator.lead} actions={<CurrencySwitch />} />

      <Notice tone="warning" title={t.simulator.disclaimerTitle}>
        {t.simulator.disclaimer}
      </Notice>

      {current.orders === 0 ? (
        <Notice tone="info">{t.simulator.noOrders}</Notice>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <Card className="space-y-5 p-5">
              <RadioCards
                name="fee-rule"
                legend={t.simulator.feeRule}
                columns={2}
                options={[
                  { value: 'current', label: t.simulator.feeCurrent },
                  { value: 'flat', label: t.simulator.feeFlat },
                ]}
                value={mode}
                onChange={setMode}
              />
              {mode === 'flat' && (
                <Field
                  htmlFor="sim-fee"
                  label={t.simulator.flatAmount(ordersBasis)}
                  help={t.simulator.basisOfOrders(ordersBasis)}
                  error={feeMinor === null ? t.simulator.invalidAmount : undefined}
                >
                  <div className="relative max-w-48">
                    <TextInput id="sim-fee" inputMode="decimal" value={feeValue} invalid={feeMinor === null} onChange={(event) => setFeeText(event.target.value)} className="pr-14 tabular-nums" />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-slate-500">{currency}</span>
                  </div>
                </Field>
              )}
              <div className="space-y-3 border-t border-slate-100 pt-4">
                {result.capabilities.hasSubtotal ? (
                  <Checkbox label={t.simulator.freeShipping} checked={thresholdOn} onChange={setThresholdOn} />
                ) : (
                  <Notice tone="info">{t.simulator.noSubtotal}</Notice>
                )}
                {thresholdOn && result.capabilities.hasSubtotal && (
                  <Field htmlFor="sim-threshold" label={t.simulator.threshold} help={t.simulator.basisOfOrders(ordersBasis)} error={thresholdMinor === null ? t.simulator.invalidAmount : undefined}>
                    <div className="relative max-w-48">
                      <TextInput id="sim-threshold" inputMode="decimal" value={thresholdValue} invalid={thresholdMinor === null} onChange={(event) => setThresholdText(event.target.value)} className="pr-14 tabular-nums" />
                      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-slate-500">{currency}</span>
                    </div>
                  </Field>
                )}
              </div>
              {simulated.conversionUnavailable && <Notice tone="warning">{t.simulator.conversionUnavailable}</Notice>}
              {threshold !== null && simulated.ordersWithoutSubtotal > 0 && <Notice tone="info">{t.simulator.withoutSubtotal(simulated.ordersWithoutSubtotal)}</Notice>}
            </Card>

            <Card className="overflow-hidden">
              <div className={TABLE.wrap}>
                <table className={TABLE.table}>
                  <thead>
                    <tr>
                      <th className={TABLE.th}>
                        <span className="sr-only">{t.simulator.feeRule}</span>
                      </th>
                      <th className={TABLE.thNum}>{t.simulator.current}</th>
                      <th className={TABLE.thNum}>{t.simulator.simulated}</th>
                      <th className={TABLE.thNum}>{t.simulator.difference}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const a = row.value(current);
                      const b = row.value(simulated);
                      const delta = a !== null && b !== null ? b - a : null;
                      return (
                        <tr key={row.key}>
                          <th scope="row" className={cx(TABLE.td, 'font-medium')}>
                            {row.label}
                          </th>
                          <td className={TABLE.tdNum}>{row.render(a)}</td>
                          <td className={cx(TABLE.tdNum, 'font-semibold text-slate-900')}>{row.render(b)}</td>
                          <td className={TABLE.tdNum}>{delta === null ? t.common.none : row.diff(delta)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
                {t.simulator.basedOn(current.orders, comparisonBasis)}
              </p>
            </Card>
          </div>

          {sweep.length > 0 && <SweepChart points={sweep} currency={currency} selected={threshold} note={t.simulator.sweepNote(feeLabel)} />}
        </>
      )}
    </div>
  );
}
