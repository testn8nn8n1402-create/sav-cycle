import { useMemo, useState } from 'react';
import { useSaveAvailability } from '../app/download';
import { downloadReport } from '../app/reports';
import { useAppState } from '../app/state';
import { EmptyState } from '../components/EmptyState';
import { IconChevronLeft, IconChevronRight, IconDownload, IconSearch } from '../components/icons';
import { IssueItem } from '../components/IssueText';
import { StatusBadge } from '../components/status';
import { Button, Card, Checkbox, Drawer, Field, PageHeader, Select, TABLE, TextInput, cx } from '../components/ui';
import { normalizeOrderRef, normalizeTracking } from '../domain/parsers/identifiers';
import type { AnalysisResult, OrderResult, OrderStatus } from '../domain/types';
import { useI18n } from '../i18n';

const PAGE_SIZE = 50;
/** Columns left out on phones: the order detail shows them all. */
const SECONDARY = 'max-sm:hidden';
type SortKey = 'gap' | 'date' | 'ref';

function compareOrders(sort: SortKey) {
  return (a: OrderResult, b: OrderResult): number => {
    if (sort === 'gap') return (b.gap ?? Number.NEGATIVE_INFINITY) - (a.gap ?? Number.NEGATIVE_INFINITY) || a.ref.localeCompare(b.ref, undefined, { numeric: true });
    if (sort === 'date') return (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.ref.localeCompare(b.ref, undefined, { numeric: true });
    return a.ref.localeCompare(b.ref, undefined, { numeric: true });
  };
}

function OrderDetail({ result, order, onClose }: { result: AnalysisResult; order: OrderResult; onClose: () => void }) {
  const { t, f } = useI18n();
  const issues = order.issueIds.map((id) => result.issues.find((issue) => issue.id === id)).filter((issue) => issue !== undefined);
  const lines = order.lineIndexes.map((index) => result.lines[index]).filter((line) => line !== undefined);
  const basis = result.settings.tax.comparisonBasis === 'net' ? t.dashboard.basisNet : t.dashboard.basisGross;
  const currency = order.currency;
  const facts: Array<[string, string]> = [
    [t.orders.colDate, f.date(order.date)],
    [t.orders.chargedOriginal, f.money(order.chargedOriginal, currency)],
    [`${t.orders.colCharged} (${basis})`, f.money(order.charged, currency)],
    [`${t.orders.colCost} (${basis})`, f.money(order.cost, currency)],
    [t.orders.colGap, f.signedMoney(order.gap, currency)],
    [t.orders.colParcels, order.parcels === null ? t.common.none : f.count(order.parcels)],
    [t.orders.colCarrier, order.carriers.length > 0 ? f.list(order.carriers) : t.common.none],
    [t.orders.colTracking, order.trackingNumbers.length > 0 ? order.trackingNumbers.join(', ') : t.common.none],
  ];

  return (
    <Drawer open onClose={onClose} title={t.orders.detailTitle(order.ref)} closeLabel={t.common.close}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={order.status} />
          <span className="text-xs text-slate-500">{t.orders.detailRows(order.rows)}</span>
        </div>
        <p className="text-sm text-slate-600">{t.statusHelp[order.status]}</p>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="text-sm font-medium break-words text-slate-900">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-slate-500">{t.orders.gapExplain}</p>

        <section>
          <h3 className="mb-2 text-sm font-semibold text-slate-900">{t.orders.detailLines}</h3>
          {lines.length === 0 ? (
            <p className="text-sm text-slate-600">{t.orders.detailNoLines}</p>
          ) : (
            <div className={cx(TABLE.wrap, 'rounded-lg border border-slate-200')}>
              <table className={TABLE.table}>
                <thead>
                  <tr>
                    <th className={TABLE.th}>{t.orders.colLine}</th>
                    <th className={TABLE.th}>{t.orders.colLabel}</th>
                    <th className={TABLE.th}>{t.orders.colCategory}</th>
                    <th className={TABLE.thNum}>{t.orders.colAmount}</th>
                    <th className={TABLE.th}>{t.orders.colMatch}</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line) => (
                    <tr key={line.index}>
                      <td className={TABLE.tdNum + ' text-left'}>{line.row}</td>
                      <td className={TABLE.td}>
                        <span className="block">{line.label ?? t.common.none}</span>
                        <span className="text-xs text-slate-500">
                          {line.carrier}
                          {line.tracking ? ` · ${line.tracking}` : ''}
                        </span>
                      </td>
                      <td className={TABLE.td}>{t.categories[line.category]}</td>
                      <td className={TABLE.tdNum}>{f.money(line.amount, line.currency)}</td>
                      <td className={TABLE.td}>{line.matchMethod ? t.matchMethod[line.matchMethod] : t.lineStatus[line.status]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold text-slate-900">{t.orders.detailIssues}</h3>
          {issues.length === 0 ? (
            <p className="text-sm text-slate-600">{t.orders.detailNoIssues}</p>
          ) : (
            <ul className="space-y-4">
              {issues.map((issue) => (
                <li key={issue.id} className="rounded-lg border border-slate-200 p-3">
                  <IssueItem issue={issue} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Drawer>
  );
}

export function OrdersPage() {
  const { t, f } = useI18n();
  const canSave = useSaveAvailability() === 'available';
  const { state } = useAppState();
  const { result } = state;
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [carrier, setCarrier] = useState('');
  const [currency, setCurrency] = useState('');
  const [onlyUncovered, setOnlyUncovered] = useState(false);
  const [sort, setSort] = useState<SortKey>('gap');
  const [page, setPage] = useState(0);
  const [openKey, setOpenKey] = useState<string | null>(null);

  const carriers = useMemo(() => [...new Set(result?.orders.flatMap((order) => order.carriers) ?? [])].sort(), [result]);
  const currencies = useMemo(() => result?.currencies.map((summary) => summary.currency) ?? [], [result]);

  const filtered = useMemo(() => {
    if (!result) return [];
    const needle = query.trim().toLowerCase();
    const refKey = normalizeOrderRef(query);
    const trackingKey = normalizeTracking(query);
    return result.orders
      .filter((order) => {
        if (status && order.status !== status) return false;
        if (carrier && !order.carriers.includes(carrier)) return false;
        if (currency && order.currency !== currency) return false;
        if (onlyUncovered && !(order.status === 'confirmed' && order.uncovered > 0)) return false;
        if (needle) {
          const inRef = order.ref.toLowerCase().includes(needle) || (refKey !== null && order.key.includes(refKey));
          const inTracking = trackingKey !== null && order.trackingNumbers.some((tracking) => tracking.includes(trackingKey));
          if (!inRef && !inTracking) return false;
        }
        return true;
      })
      .sort(compareOrders(sort));
  }, [result, query, status, carrier, currency, onlyUncovered, sort]);

  if (!result) {
    return (
      <div>
        <PageHeader title={t.orders.title} />
        <EmptyState />
      </div>
    );
  }

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pageCount - 1);
  const visible = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const open = openKey === null ? null : result.orders.find((order) => order.key === openKey) ?? null;
  const resetPage = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(0);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t.orders.title}
        lead={t.orders.lead}
        actions={
          canSave && (
            <Button onClick={() => void downloadReport('orders', result, t, f.lang === 'fr' ? 'excelEurope' : 'standard', { orders: filtered })} disabled={filtered.length === 0}>
              <IconDownload size={16} />
              {t.orders.export}
            </Button>
          )
        }
      />

      <Card className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))_minmax(0,1.3fr)] xl:items-end">
        <Field htmlFor="orders-search" label={t.orders.search}>
          <div className="relative">
            <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
            <TextInput id="orders-search" type="search" value={query} onChange={(event) => resetPage(setQuery)(event.target.value)} className="pl-9" autoComplete="off" />
          </div>
        </Field>
        <Field htmlFor="orders-status" label={t.orders.status}>
          <Select id="orders-status" value={status} onChange={(event) => resetPage(setStatus)(event.target.value as OrderStatus | '')}>
            <option value="">{t.common.all}</option>
            {(['confirmed', 'review', 'unmatched', 'excluded'] as const).map((value) => (
              <option key={value} value={value}>
                {t.status[value]}
              </option>
            ))}
          </Select>
        </Field>
        <Field htmlFor="orders-carrier" label={t.orders.carrier}>
          <Select id="orders-carrier" value={carrier} onChange={(event) => resetPage(setCarrier)(event.target.value)}>
            <option value="">{t.common.all}</option>
            {carriers.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </Field>
        <Field htmlFor="orders-currency" label={t.orders.currency}>
          <Select id="orders-currency" value={currency} onChange={(event) => resetPage(setCurrency)(event.target.value)}>
            <option value="">{t.common.all}</option>
            {currencies.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </Field>
        <Field htmlFor="orders-sort" label={t.orders.sortBy}>
          <Select id="orders-sort" value={sort} onChange={(event) => resetPage(setSort)(event.target.value as SortKey)}>
            <option value="gap">{t.orders.sortGap}</option>
            <option value="date">{t.orders.sortDate}</option>
            <option value="ref">{t.orders.sortRef}</option>
          </Select>
        </Field>
        <div className="sm:col-span-2 lg:col-span-3 xl:col-span-5">
          <Checkbox label={t.orders.onlyUncovered} checked={onlyUncovered} onChange={resetPage(setOnlyUncovered)} />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-600">{t.orders.noResults}</p>
        ) : (
          <div className={TABLE.wrap}>
            <table className={TABLE.table}>
              <thead>
                <tr>
                  <th className={TABLE.th}>{t.orders.colOrder}</th>
                  <th className={cx(TABLE.th, SECONDARY)}>{t.orders.colDate}</th>
                  <th className={cx(TABLE.th, SECONDARY)}>{t.orders.colCarrier}</th>
                  <th className={cx(TABLE.thNum, SECONDARY)}>{t.orders.colParcels}</th>
                  <th className={cx(TABLE.thNum, SECONDARY)}>{t.orders.colCharged}</th>
                  <th className={cx(TABLE.thNum, SECONDARY)}>{t.orders.colCost}</th>
                  <th className={TABLE.thNum}>{t.orders.colGap}</th>
                  <th className={TABLE.th}>{t.orders.colStatus}</th>
                  <th className={cx(TABLE.thNum, SECONDARY)}>{t.orders.colIssues}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((order) => (
                  <tr key={order.key} className="hover:bg-slate-50">
                    <td className={TABLE.td}>
                      <button
                        type="button"
                        onClick={() => setOpenKey(order.key)}
                        aria-label={t.orders.openDetail(order.ref)}
                        className="font-medium text-navy-700 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-emerald-600"
                      >
                        {order.ref}
                      </button>
                    </td>
                    <td className={cx(TABLE.td, SECONDARY, 'whitespace-nowrap tabular-nums')}>{f.date(order.date)}</td>
                    <td className={cx(TABLE.td, SECONDARY)}>{order.primaryCarrier ?? t.common.none}</td>
                    <td className={cx(TABLE.tdNum, SECONDARY)}>{order.parcels === null ? t.common.none : order.parcels}</td>
                    <td className={cx(TABLE.tdNum, SECONDARY)}>{f.money(order.charged, order.currency)}</td>
                    <td className={cx(TABLE.tdNum, SECONDARY)}>{f.money(order.cost, order.currency)}</td>
                    <td className={cx(TABLE.tdNum, 'font-medium', order.gap !== null && order.gap > 0 ? 'text-slate-900' : 'text-slate-600')}>{f.signedMoney(order.gap, order.currency)}</td>
                    <td className={TABLE.td}>
                      <StatusBadge status={order.status} />
                    </td>
                    <td className={cx(TABLE.tdNum, SECONDARY)}>{order.issueIds.length > 0 ? order.issueIds.length : t.common.none}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
          <span className="tabular-nums">
            {filtered.length === 0 ? '0' : t.orders.range(f.count(current * PAGE_SIZE + 1), f.count(Math.min(filtered.length, (current + 1) * PAGE_SIZE)), f.count(filtered.length))}
          </span>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setPage(current - 1)} disabled={current === 0} aria-label={t.common.previous}>
              <IconChevronLeft size={16} />
            </Button>
            <Button size="sm" onClick={() => setPage(current + 1)} disabled={current >= pageCount - 1} aria-label={t.common.next}>
              <IconChevronRight size={16} />
            </Button>
          </div>
        </div>
      </Card>

      {open && <OrderDetail result={result} order={open} onClose={() => setOpenKey(null)} />}
    </div>
  );
}
