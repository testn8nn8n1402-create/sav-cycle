import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
  type TooltipContentProps,
} from 'recharts';
import { COMPOSITION_CATEGORIES, type CompositionRow } from '../../domain/report/composition';
import type { ThresholdPoint } from '../../domain/simulator/simulate';
import type { CarrierBreakdown, PeriodBreakdown } from '../../domain/types';
import { useI18n } from '../../i18n';
import { TABLE } from '../ui';
import { ChartCard, type LegendItem } from './ChartCard';
import { AXIS_TICK, CATEGORY_COLORS, CHROME, SERIES } from './palette';
import { TooltipBox } from './TooltipBox';

type AnyTooltipProps = TooltipContentProps;

/** First data row under the pointer (Recharts gives the whole datum in `payload`). */
function hovered<T>(props: AnyTooltipProps): T | null {
  if (!props.active || props.payload.length === 0) return null;
  return (props.payload[0]?.payload as T | undefined) ?? null;
}

const GRID = <CartesianGrid stroke={CHROME.grid} vertical={false} />;

/* ------------------------------------------------------------------------------------------------
 * Charged vs cost by period (grouped columns)
 * ---------------------------------------------------------------------------------------------- */

interface PeriodDatum extends PeriodBreakdown {
  label: string;
}

export function PeriodChart({ rows, currency, granularity, controls, note }: { rows: PeriodBreakdown[]; currency: string; granularity: 'month' | 'week'; controls?: React.ReactNode; note?: React.ReactNode }) {
  const { t, f } = useI18n();
  const data: PeriodDatum[] = rows.map((row) => ({ ...row, label: granularity === 'month' ? f.month(row.period) : f.week(row.period, row.start) }));
  const legend: LegendItem[] = [
    { label: t.dashboard.charged, color: SERIES.charged },
    { label: t.dashboard.cost, color: SERIES.cost },
  ];

  const tooltip = (props: AnyTooltipProps) => {
    const row = hovered<PeriodDatum>(props);
    if (!row) return null;
    return (
      <TooltipBox
        title={`${row.label} · ${f.count(row.orders)} ${t.dashboard.orders.toLowerCase()}`}
        rows={[
          { key: 'charged', label: t.dashboard.charged, value: f.money(row.charged, currency), color: SERIES.charged },
          { key: 'cost', label: t.dashboard.cost, value: f.money(row.cost, currency), color: SERIES.cost },
        ]}
        footer={[
          { key: 'uncovered', label: t.dashboard.uncovered, value: f.money(row.uncovered, currency) },
          { key: 'net', label: t.dashboard.net, value: f.signedMoney(row.net, currency) },
        ]}
      />
    );
  };

  const table = (
    <div className={TABLE.wrap}>
      <table className={TABLE.table}>
        <thead>
          <tr>
            <th className={TABLE.th}>{t.dashboard.periodCol}</th>
            <th className={TABLE.thNum}>{t.dashboard.orders}</th>
            <th className={TABLE.thNum}>{t.dashboard.charged}</th>
            <th className={TABLE.thNum}>{t.dashboard.cost}</th>
            <th className={TABLE.thNum}>{t.dashboard.uncovered}</th>
            <th className={TABLE.thNum}>{t.dashboard.net}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.period}>
              <td className={TABLE.td}>{row.label}</td>
              <td className={TABLE.tdNum}>{f.count(row.orders)}</td>
              <td className={TABLE.tdNum}>{f.money(row.charged, currency)}</td>
              <td className={TABLE.tdNum}>{f.money(row.cost, currency)}</td>
              <td className={TABLE.tdNum}>{f.money(row.uncovered, currency)}</td>
              <td className={TABLE.tdNum}>{f.signedMoney(row.net, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <ChartCard title={t.dashboard.byPeriod} legend={legend} controls={controls} table={table} note={note}>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="22%">
          {GRID}
          <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHROME.axis }} interval="preserveStartEnd" minTickGap={8} />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={72} tickFormatter={(value: number) => f.compactMoney(value, currency)} />
          <Tooltip content={tooltip} cursor={{ fill: CHROME.cursor }} isAnimationActive={false} />
          <Bar dataKey="charged" name={t.dashboard.charged} fill={SERIES.charged} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          <Bar dataKey="cost" name={t.dashboard.cost} fill={SERIES.cost} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Charged vs cost by carrier (grouped horizontal bars)
 * ---------------------------------------------------------------------------------------------- */

export function CarrierChart({ rows, currency, note }: { rows: CarrierBreakdown[]; currency: string; note?: React.ReactNode }) {
  const { t, f } = useI18n();
  const legend: LegendItem[] = [
    { label: t.dashboard.charged, color: SERIES.charged },
    { label: t.dashboard.cost, color: SERIES.cost },
  ];
  const coverage = (row: CarrierBreakdown) => (row.cost > 0 ? row.charged / row.cost : null);

  const tooltip = (props: AnyTooltipProps) => {
    const row = hovered<CarrierBreakdown>(props);
    if (!row) return null;
    return (
      <TooltipBox
        title={`${row.carrier} · ${f.count(row.orders)} ${t.dashboard.orders.toLowerCase()}`}
        rows={[
          { key: 'charged', label: t.dashboard.charged, value: f.money(row.charged, currency), color: SERIES.charged },
          { key: 'cost', label: t.dashboard.cost, value: f.money(row.cost, currency), color: SERIES.cost },
        ]}
        footer={[
          { key: 'uncovered', label: t.dashboard.uncovered, value: f.money(row.uncovered, currency) },
          { key: 'coverage', label: t.dashboard.coverage, value: f.percent(coverage(row)) },
        ]}
      />
    );
  };

  const table = (
    <div className={TABLE.wrap}>
      <table className={TABLE.table}>
        <thead>
          <tr>
            <th className={TABLE.th}>{t.dashboard.carrier}</th>
            <th className={TABLE.thNum}>{t.dashboard.orders}</th>
            <th className={TABLE.thNum}>{t.dashboard.charged}</th>
            <th className={TABLE.thNum}>{t.dashboard.cost}</th>
            <th className={TABLE.thNum}>{t.dashboard.uncovered}</th>
            <th className={TABLE.thNum}>{t.dashboard.net}</th>
            <th className={TABLE.thNum}>{t.dashboard.coverage}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.carrier}>
              <td className={TABLE.td}>{row.carrier}</td>
              <td className={TABLE.tdNum}>{f.count(row.orders)}</td>
              <td className={TABLE.tdNum}>{f.money(row.charged, currency)}</td>
              <td className={TABLE.tdNum}>{f.money(row.cost, currency)}</td>
              <td className={TABLE.tdNum}>{f.money(row.uncovered, currency)}</td>
              <td className={TABLE.tdNum}>{f.signedMoney(row.net, currency)}</td>
              <td className={TABLE.tdNum}>{f.percent(coverage(row))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const height = Math.max(160, rows.length * 64 + 48);
  return (
    <ChartCard title={t.dashboard.byCarrier} legend={legend} table={table} note={note}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 96, bottom: 0, left: 4 }} barGap={2} barCategoryGap="28%">
          <CartesianGrid stroke={CHROME.grid} horizontal={false} />
          <XAxis type="number" tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={(value: number) => f.compactMoney(value, currency)} />
          <YAxis type="category" dataKey="carrier" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHROME.axis }} width={112} />
          <Tooltip content={tooltip} cursor={{ fill: CHROME.cursor }} isAnimationActive={false} />
          <Bar dataKey="charged" name={t.dashboard.charged} fill={SERIES.charged} radius={[0, 4, 4, 0]} maxBarSize={24} isAnimationActive={false}>
            <LabelList dataKey="charged" position="right" formatter={(value: unknown) => f.money(Number(value), currency)} fill={CHROME.tick} fontSize={11} />
          </Bar>
          <Bar dataKey="cost" name={t.dashboard.cost} fill={SERIES.cost} radius={[0, 4, 4, 0]} maxBarSize={24} isAnimationActive={false}>
            <LabelList dataKey="cost" position="right" formatter={(value: unknown) => f.money(Number(value), currency)} fill={CHROME.tick} fontSize={11} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Cost composition by carrier (stacked horizontal bars)
 * ---------------------------------------------------------------------------------------------- */

type CompositionCategory = (typeof COMPOSITION_CATEGORIES)[number];

interface CompositionDatum extends Record<CompositionCategory, number> {
  carrier: string;
  row: CompositionRow;
  positive: number;
}

/** Stacked segment: square at the baseline, 4 px rounded data end, 2 px surface gap (stroke). */
function StackSegment({ x, y, width, height, fill, roundEnd }: { x: number; y: number; width: number; height: number; fill: string; roundEnd: boolean }) {
  if (!(width > 0) || !(height > 0)) return null;
  const r = roundEnd ? Math.min(4, width / 2, height / 2) : 0;
  const right = x + width;
  const d = r > 0
    ? `M${x},${y}H${right - r}A${r},${r} 0 0 1 ${right},${y + r}V${y + height - r}A${r},${r} 0 0 1 ${right - r},${y + height}H${x}Z`
    : `M${x},${y}H${right}V${y + height}H${x}Z`;
  return <path d={d} fill={fill} stroke={CHROME.surface} strokeWidth={2} />;
}

export function CompositionChart({ rows, currency }: { rows: CompositionRow[]; currency: string }) {
  const { t, f } = useI18n();
  const categories = COMPOSITION_CATEGORIES.filter((category) => rows.some((row) => row.charges[category] > 0));
  const data: CompositionDatum[] = rows.map((row) => {
    const datum = { carrier: row.carrier, row, positive: 0 } as CompositionDatum;
    for (const category of COMPOSITION_CATEGORIES) {
      datum[category] = row.charges[category];
      datum.positive += row.charges[category];
    }
    return datum;
  });
  const lastCategory = (datum: CompositionDatum) => [...categories].reverse().find((category) => datum[category] > 0);
  const legend: LegendItem[] = categories.map((category) => ({ label: t.categories[category], color: CATEGORY_COLORS[category] }));

  const tooltip = (props: AnyTooltipProps) => {
    const datum = hovered<CompositionDatum>(props);
    if (!datum) return null;
    return (
      <TooltipBox
        title={datum.carrier}
        rows={categories
          .filter((category) => datum[category] > 0)
          .map((category) => ({
            key: category,
            label: `${t.categories[category]} (${f.percent(datum.positive > 0 ? datum[category] / datum.positive : null, 0)})`,
            value: f.money(datum[category], currency),
            color: CATEGORY_COLORS[category],
          }))}
        footer={[
          ...(datum.row.credits < 0 ? [{ key: 'credits', label: t.dashboard.credits, value: f.signedMoney(datum.row.credits, currency) }] : []),
          { key: 'total', label: t.dashboard.cost, value: f.money(datum.row.total, currency) },
        ]}
      />
    );
  };

  const table = (
    <div className={TABLE.wrap}>
      <table className={TABLE.table}>
        <thead>
          <tr>
            <th className={TABLE.th}>{t.dashboard.carrier}</th>
            {categories.map((category) => (
              <th key={category} className={TABLE.thNum}>
                {t.categories[category]}
              </th>
            ))}
            <th className={TABLE.thNum}>{t.dashboard.credits}</th>
            <th className={TABLE.thNum}>{t.dashboard.cost}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.carrier}>
              <td className={TABLE.td}>{row.carrier}</td>
              {categories.map((category) => (
                <td key={category} className={TABLE.tdNum}>
                  {f.money(row.charges[category], currency)}
                </td>
              ))}
              <td className={TABLE.tdNum}>{f.signedMoney(row.credits, currency)}</td>
              <td className={TABLE.tdNum}>{f.money(row.total, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const height = Math.max(140, rows.length * 52 + 40);
  return (
    <ChartCard title={t.dashboard.composition} legend={legend} table={table} note={t.dashboard.compositionNote}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, bottom: 0, left: 4 }} barCategoryGap="30%">
          <CartesianGrid stroke={CHROME.grid} horizontal={false} />
          <XAxis type="number" tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={(value: number) => f.compactMoney(value, currency)} />
          <YAxis type="category" dataKey="carrier" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHROME.axis }} width={112} />
          <Tooltip content={tooltip} cursor={{ fill: CHROME.cursor }} isAnimationActive={false} />
          {categories.map((category) => (
            <Bar
              key={category}
              dataKey={category}
              name={t.categories[category]}
              stackId="cost"
              fill={CATEGORY_COLORS[category]}
              maxBarSize={24}
              isAnimationActive={false}
              shape={(props: BarShapeProps) => (
                <StackSegment
                  x={props.x}
                  y={props.y}
                  width={props.width}
                  height={props.height}
                  fill={CATEGORY_COLORS[category]}
                  roundEnd={lastCategory(props.payload as CompositionDatum) === category}
                />
              )}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Simulator: net result by free-shipping threshold (line)
 * ---------------------------------------------------------------------------------------------- */

export function SweepChart({ points, currency, selected, note }: { points: ThresholdPoint[]; currency: string; selected: number | null; note?: React.ReactNode }) {
  const { t, f } = useI18n();
  const selectedPoint = selected === null ? undefined : points.reduce<ThresholdPoint | undefined>((best, point) => (!best || Math.abs(point.threshold - selected) < Math.abs(best.threshold - selected) ? point : best), undefined);

  const tooltip = (props: AnyTooltipProps) => {
    const point = hovered<ThresholdPoint>(props);
    if (!point) return null;
    return (
      <TooltipBox
        title={`${t.simulator.sweepThreshold}${f.colon}${f.money(point.threshold, currency)}`}
        rows={[{ key: 'net', label: t.simulator.rowNet, value: f.signedMoney(point.net, currency), color: SERIES.net, shape: 'line' }]}
        footer={[
          { key: 'charged', label: t.simulator.rowCharged, value: f.money(point.charged, currency) },
          { key: 'uncovered', label: t.simulator.rowUncovered, value: f.money(point.uncovered, currency) },
          { key: 'free', label: t.simulator.rowFree, value: f.count(point.freeShippingOrders) },
        ]}
      />
    );
  };

  const table = (
    <div className={`${TABLE.wrap} max-h-80 overflow-y-auto`}>
      <table className={TABLE.table}>
        <thead>
          <tr>
            <th className={TABLE.th}>{t.simulator.sweepThreshold}</th>
            <th className={TABLE.thNum}>{t.simulator.rowNet}</th>
            <th className={TABLE.thNum}>{t.simulator.rowCharged}</th>
            <th className={TABLE.thNum}>{t.simulator.rowUncovered}</th>
            <th className={TABLE.thNum}>{t.simulator.rowFree}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.threshold}>
              <td className={TABLE.tdNum + ' text-left'}>{f.money(point.threshold, currency)}</td>
              <td className={TABLE.tdNum}>{f.signedMoney(point.net, currency)}</td>
              <td className={TABLE.tdNum}>{f.money(point.charged, currency)}</td>
              <td className={TABLE.tdNum}>{f.money(point.uncovered, currency)}</td>
              <td className={TABLE.tdNum}>{f.count(point.freeShippingOrders)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <ChartCard title={t.simulator.sweepTitle} table={table} note={note}>
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={points} margin={{ top: 16, right: 16, bottom: 0, left: 0 }}>
          {GRID}
          <XAxis
            dataKey="threshold"
            type="number"
            domain={['dataMin', 'dataMax']}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: CHROME.axis }}
            tickFormatter={(value: number) => f.compactMoney(value, currency)}
          />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={72} tickFormatter={(value: number) => f.compactMoney(value, currency)} />
          <Tooltip content={tooltip} cursor={{ stroke: CHROME.axis, strokeWidth: 1 }} isAnimationActive={false} />
          <ReferenceLine
            y={0}
            stroke={CHROME.reference}
            strokeDasharray="4 4"
            strokeWidth={1.5}
            label={{ value: `${t.simulator.sweepBreakEven} · ${f.money(0, currency)}`, position: 'insideBottomRight', fill: CHROME.tick, fontSize: 11 }}
          />
          <Line type="monotone" dataKey="net" name={t.simulator.rowNet} stroke={SERIES.net} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: CHROME.surface, strokeWidth: 2 }} isAnimationActive={false} />
          {selectedPoint && (
            <ReferenceDot x={selectedPoint.threshold} y={selectedPoint.net} r={5} fill={SERIES.net} stroke={CHROME.surface} strokeWidth={2} />
          )}
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
