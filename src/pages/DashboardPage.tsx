import { useMemo, useState } from 'react';
import { countIssues } from '../app/derive';
import { ROUTES } from '../app/router';
import { useAnalysisRunner, useAppState, useCurrencySummary } from '../app/state';
import { CarrierChart, CompositionChart, PeriodChart } from '../components/charts/charts';
import { CurrencySwitch } from '../components/CurrencySwitch';
import { EmptyState } from '../components/EmptyState';
import { ExportPanel } from '../components/ExportPanel';
import { IconArrowRight, IconRefresh } from '../components/icons';
import { StatusIcon } from '../components/status';
import { Button, ButtonLink, Card, FitFigure, Notice, PageHeader, Segmented, StatTile } from '../components/ui';
import { costComposition } from '../domain/report/composition';
import type { OrderStatus } from '../domain/types';
import { useI18n } from '../i18n';

const STATUSES: OrderStatus[] = ['confirmed', 'review', 'unmatched', 'excluded'];

export function DashboardPage() {
  const { t, f } = useI18n();
  const { state } = useAppState();
  const summary = useCurrencySummary();
  const runner = useAnalysisRunner();
  const [granularity, setGranularity] = useState<'month' | 'week'>('month');
  const { result } = state;

  const composition = useMemo(() => (result && summary ? costComposition(result, summary.currency) : []), [result, summary]);
  const signals = useMemo(() => {
    if (!result || !summary) return [];
    const currency = summary.currency;
    return [
      { label: t.dashboard.signalDuplicates, count: countIssues(result, ['DUPLICATE_LINE_ID', 'POSSIBLE_DUPLICATE_CHARGE'], currency) },
      { label: t.dashboard.signalUnmatched, count: summary.unmatchedLines.count },
      { label: t.dashboard.signalNegative, count: countIssues(result, ['NEGATIVE_NET_COST'], currency) },
      { label: t.dashboard.signalCurrency, count: countIssues(result, ['CURRENCY_MISMATCH'], currency) },
    ];
  }, [result, summary, t]);

  if (!result || !summary) {
    return (
      <div>
        <PageHeader title={t.dashboard.title} />
        <EmptyState />
      </div>
    );
  }

  const { currency, confirmed } = summary;
  const basis = result.settings.tax.comparisonBasis === 'net' ? t.dashboard.basisNet : t.dashboard.basisGross;
  const period = result.periods.orders ? t.dashboard.period(f.date(result.periods.orders.min), f.date(result.periods.orders.max)) : undefined;
  const excluded = summary.excludedCharges.duties + summary.excludedCharges.vat;
  const rows = granularity === 'month' ? summary.byMonth : summary.byWeek;

  return (
    <div className="space-y-6">
      <PageHeader title={t.dashboard.title} lead={period} actions={<CurrencySwitch />} />

      {state.demo && <Notice tone="info">{t.dashboard.demoBanner}</Notice>}
      {state.stale && (
        <Notice
          tone="warning"
          action={
            <Button size="sm" onClick={() => void runner.run()} disabled={!runner.ready || runner.running}>
              <IconRefresh size={14} />
              {t.dashboard.rerun}
            </Button>
          }
        >
          {t.dashboard.staleBanner}
        </Notice>
      )}
      {result.currencies.length > 1 && <p className="-mt-2 text-xs text-slate-500">{t.dashboard.currencyNote}</p>}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card tone="dark" className="flex flex-col justify-between p-6 xl:row-span-2">
          <div>
            <p className="text-sm font-medium text-navy-100">{t.dashboard.heroLabel}</p>
            <FitFigure
              data-kpi="uncovered"
              text={f.money(confirmed.uncovered, currency)}
              max="var(--hero-max)"
              className="mt-3 [--hero-max:2.25rem] sm:[--hero-max:3rem]"
            />
            <p className="mt-3 text-sm text-navy-100">{t.dashboard.heroShare(f.percent(summary.uncoveredShare))}</p>
            <p className="mt-1 text-sm text-navy-200">{t.dashboard.heroOrders(confirmed.ordersWithUncovered)}</p>
          </div>
          <p className="mt-6 border-t border-white/10 pt-3 text-xs text-navy-200">{t.dashboard.basisNote(basis)}</p>
        </Card>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:col-span-2">
          <StatTile label={t.dashboard.tileOrders} value={f.count(summary.orders.total)} sub={t.dashboard.tileOrdersSub(summary.orders.confirmed)} />
          <StatTile label={t.dashboard.tileCharged} value={f.money(confirmed.charged, currency)} />
          <StatTile label={t.dashboard.tileCost} value={f.money(confirmed.cost, currency)} />
          <StatTile label={t.dashboard.net} value={f.signedMoney(confirmed.net, currency)} sub={`${t.dashboard.coverage}${f.colon}${f.percent(summary.coverageRate)}`} />
          <StatTile label={t.dashboard.tileUnmatched} value={f.count(summary.orders.unmatched)} sub={t.dashboard.tileUnmatchedSub} />
          <StatTile label={t.dashboard.tileReview} value={f.count(summary.orders.review)} sub={t.dashboard.tileReviewSub} />
        </div>
      </div>

      <ul className="space-y-1 text-sm text-slate-600">
        {summary.review.orders > 0 && (
          <li>{t.dashboard.reviewNote(summary.review.orders, f.money(summary.review.charged, currency), f.money(summary.review.cost, currency))}</li>
        )}
        {confirmed.surplus > 0 && <li>{t.dashboard.netNote(f.money(confirmed.surplus, currency), f.signedMoney(confirmed.net, currency))}</li>}
        {excluded !== 0 && <li>{t.dashboard.excludedCharges(f.money(excluded, currency))}</li>}
      </ul>

      {summary.orders.confirmed === 0 ? (
        <Notice tone="warning" action={<ButtonLink to={ROUTES.controls} size="sm">{t.dashboard.seeControls}</ButtonLink>}>
          {t.dashboard.noConfirmed}
        </Notice>
      ) : (
        <>
          <PeriodChart
            rows={rows}
            currency={currency}
            granularity={granularity}
            controls={
              <Segmented
                label={t.dashboard.periodCol}
                options={[
                  { value: 'month', label: t.dashboard.month },
                  { value: 'week', label: t.dashboard.week },
                ]}
                value={granularity}
                onChange={setGranularity}
              />
            }
            note={summary.undatedConfirmedOrders > 0 ? t.dashboard.undated(summary.undatedConfirmedOrders) : undefined}
          />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <CarrierChart rows={summary.byCarrier} currency={currency} note={t.dashboard.byCarrierNote} />
            <CompositionChart rows={composition} currency={currency} />
          </div>
        </>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-base font-semibold text-slate-900">{t.dashboard.statusTitle}</h2>
          <ul className="mt-4 divide-y divide-slate-100">
            {STATUSES.map((status) => {
              const count = summary.orders[status];
              return (
                <li key={status} className="flex items-start gap-3 py-2.5">
                  <StatusIcon status={status} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">{t.status[status]}</p>
                    <p className="text-xs text-slate-500">{t.statusHelp[status]}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-slate-900 tabular-nums">{f.count(count)}</p>
                    <p className="text-xs text-slate-500 tabular-nums">{f.percent(summary.orders.total > 0 ? count / summary.orders.total : null, 0)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card className="flex flex-col p-5">
          <h2 className="text-base font-semibold text-slate-900">{t.dashboard.signalsTitle}</h2>
          <p className="mt-1 text-xs text-slate-500">{t.dashboard.signalsNote}</p>
          <ul className="mt-3 divide-y divide-slate-100">
            {signals.map((signal) => (
              <li key={signal.label} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="text-slate-800">{signal.label}</span>
                <span className="font-semibold text-slate-900 tabular-nums">{f.count(signal.count)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-auto pt-4">
            <ButtonLink to={ROUTES.controls} size="sm">
              {t.dashboard.seeControls}
              <IconArrowRight size={14} />
            </ButtonLink>
          </div>
        </Card>
      </div>

      <ExportPanel />
    </div>
  );
}
