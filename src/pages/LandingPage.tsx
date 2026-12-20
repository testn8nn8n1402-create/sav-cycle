import { useId, useState } from 'react';
import { parseUserAmount } from '../app/amount-input';
import { LANDING_SECTIONS, ROUTES } from '../app/router';
import { useLoadDemo } from '../app/useDemo';
import { IconArrowRight, IconCheck, IconCheckCircle, IconEyeOff, IconLock, IconPlay, IconShield } from '../components/icons';
import { Badge, Button, ButtonLink, Card, Field, TextInput, cx } from '../components/ui';
import { grossToNet, parseRateToBasisPoints } from '../domain/money';
import { useI18n } from '../i18n';

const CURRENCY = 'CHF';

function SectionTitle({ id, title, lead }: { id?: string; title: string; lead?: string }) {
  return (
    <div className="max-w-3xl">
      <h2 id={id} className="scroll-mt-24 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
        {title}
      </h2>
      {lead && <p className="mt-3 text-slate-600">{lead}</p>}
    </div>
  );
}

/** Worked example: every figure is computed (8.1 % VAT), not typed in. */
function WorkedExample() {
  const { t, f } = useI18n();
  const paidGross = 790;
  const paidNet = grossToNet(paidGross, 810);
  const base = 890;
  const surcharge = 580;
  const gap = base + surcharge - paidNet;
  return (
    <Card className="p-6">
      <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">{t.landing.exampleTitle}</p>
      <p className="mt-3 leading-relaxed text-slate-700">
        {t.landing.exampleText(f.money(paidGross, CURRENCY), f.money(paidNet, CURRENCY), f.money(base, CURRENCY), f.money(surcharge, CURRENCY), f.money(gap, CURRENCY))}
      </p>
      <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          [t.landing.calcPaidNet, f.money(paidNet, CURRENCY)],
          [t.landing.calcCost, f.money(base + surcharge, CURRENCY)],
          [t.landing.calcGap, f.signedMoney(gap, CURRENCY)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg bg-slate-50 px-3 py-2">
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function Calculator() {
  const { t, f } = useI18n();
  const id = useId();
  const [values, setValues] = useState({ fee: '7.90', vat: '8.1', base: '8.90', surcharges: '1.20', parcels: '1', orders: '300' });
  const fee = parseUserAmount(values.fee);
  const vat = parseRateToBasisPoints(values.vat);
  const base = parseUserAmount(values.base);
  const surcharges = parseUserAmount(values.surcharges);
  const parcels = /^\d{1,2}$/.test(values.parcels.trim()) ? Number(values.parcels) : null;
  const orders = /^\d{1,6}$/.test(values.orders.trim()) ? Number(values.orders) : null;
  const valid = fee !== null && vat !== null && base !== null && surcharges !== null && parcels !== null && parcels > 0 && orders !== null;

  const paidNet = valid ? grossToNet(fee, vat) : null;
  const cost = valid ? (base + surcharges) * parcels : null;
  const gap = paidNet !== null && cost !== null ? cost - paidNet : null;

  const inputs: Array<{ key: keyof typeof values; label: string; suffix?: string; decimal?: boolean }> = [
    { key: 'fee', label: t.landing.calcFeeGross, suffix: CURRENCY, decimal: true },
    { key: 'vat', label: t.landing.calcVat, suffix: '%', decimal: true },
    { key: 'base', label: t.landing.calcBase, suffix: CURRENCY, decimal: true },
    { key: 'surcharges', label: t.landing.calcSurcharges, suffix: CURRENCY, decimal: true },
    { key: 'parcels', label: t.landing.calcParcels },
    { key: 'orders', label: t.landing.calcOrders },
  ];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <Card className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2">
        {inputs.map((input) => (
          <Field key={input.key} htmlFor={`${id}-${input.key}`} label={input.label}>
            <div className="relative">
              <TextInput
                id={`${id}-${input.key}`}
                inputMode={input.decimal ? 'decimal' : 'numeric'}
                value={values[input.key]}
                onChange={(event) => setValues({ ...values, [input.key]: event.target.value })}
                className={cx('tabular-nums', input.suffix && 'pr-12')}
              />
              {input.suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-slate-500">{input.suffix}</span>}
            </div>
          </Field>
        ))}
      </Card>
      <Card tone="dark" className="flex flex-col p-6" aria-live="polite">
        {!valid || paidNet === null || cost === null || gap === null || orders === null ? (
          <p className="text-navy-100">{t.landing.calcInvalid}</p>
        ) : (
          <>
            <dl className="space-y-3">
              <div className="flex justify-between gap-4">
                <dt className="text-navy-100">{t.landing.calcPaidNet}</dt>
                <dd className="font-medium tabular-nums">{f.money(paidNet, CURRENCY)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-navy-100">{t.landing.calcCost}</dt>
                <dd className="font-medium tabular-nums">{f.money(cost, CURRENCY)}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-white/10 pt-3">
                <dt className="font-medium">{t.landing.calcGap}</dt>
                <dd className="font-semibold tabular-nums">{f.signedMoney(gap, CURRENCY)}</dd>
              </div>
            </dl>
            {gap > 0 ? (
              <div className="mt-6">
                <p className="text-sm text-navy-100">{t.landing.calcMonthly}</p>
                <p className="mt-1 text-4xl font-semibold tracking-tight break-words">{f.money(gap * orders, CURRENCY)}</p>
              </div>
            ) : (
              <p className="mt-6 flex items-center gap-2 text-emerald-200">
                <IconCheckCircle size={18} />
                {t.landing.calcCovered}
              </p>
            )}
          </>
        )}
        <p className="mt-auto pt-6 text-xs leading-relaxed text-navy-200">{t.landing.calcDisclaimer}</p>
      </Card>
    </div>
  );
}

export function LandingPage() {
  const { t } = useI18n();
  const demo = useLoadDemo();
  const privacyIcons = [IconLock, IconEyeOff, IconShield];

  return (
    <>
      <section className="bg-navy-950 text-white">
        <div className="mx-auto grid grid-cols-1 max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-center lg:py-24">
          <div>
            <p className="text-sm font-semibold text-emerald-300">{t.landing.eyebrow}</p>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">{t.landing.title}</h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-navy-100">{t.landing.lead}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to={ROUTES.import} variant="primary" size="lg">
                {t.landing.ctaAnalyze}
                <IconArrowRight size={18} />
              </ButtonLink>
              <Button variant="inverse" size="lg" onClick={demo.load} disabled={demo.loading}>
                <IconPlay size={16} />
                {t.landing.ctaDemo}
              </Button>
            </div>
            <p className="mt-4 text-sm text-navy-200">{t.landing.ctaNote}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
            <p className="text-sm font-semibold text-white">{t.landing.heroPanelTitle}</p>
            <ul className="mt-4 space-y-3">
              {t.landing.heroPanelItems.map((item) => (
                <li key={item} className="flex items-start gap-3 text-navy-50">
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                    <IconCheck size={14} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl space-y-8 px-4 py-16 sm:px-6">
        <SectionTitle title={t.landing.problemTitle} lead={t.landing.problemLead} />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {t.landing.problems.map((problem) => (
            <Card key={problem.title} className="p-5">
              <h3 className="font-semibold text-slate-900">{problem.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{problem.text}</p>
            </Card>
          ))}
        </div>
        <WorkedExample />
      </section>

      <section className="bg-slate-50">
        <div className="mx-auto max-w-6xl space-y-8 px-4 py-16 sm:px-6">
          <SectionTitle id={LANDING_SECTIONS.calculator} title={t.landing.calcTitle} lead={t.landing.calcLead} />
          <Calculator />
        </div>
      </section>

      <section className="mx-auto max-w-6xl space-y-8 px-4 py-16 sm:px-6">
        <SectionTitle id={LANDING_SECTIONS.how} title={t.landing.howTitle} />
        <ol className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {t.landing.steps.map((step, index) => (
            <li key={step.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="flex size-8 items-center justify-center rounded-full bg-navy-950 text-sm font-semibold text-white">{index + 1}</span>
              <h3 className="mt-4 font-semibold text-slate-900">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.text}</p>
            </li>
          ))}
        </ol>
        <div className="space-y-4 pt-4">
          <h3 className="text-xl font-semibold text-slate-900">{t.landing.distinguishTitle}</h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {t.landing.distinguish.map((item, index) => (
              <Card key={item.title} className={cx('border-t-4 p-5', ['border-t-navy-700', 'border-t-amber-500', 'border-t-slate-400'][index])}>
                <h4 className="font-semibold text-slate-900">{item.title}</h4>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.text}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-navy-950 text-white">
        <div className="mx-auto max-w-6xl space-y-8 px-4 py-16 sm:px-6">
          <h2 id={LANDING_SECTIONS.privacy} className="scroll-mt-24 text-2xl font-semibold tracking-tight sm:text-3xl">
            {t.landing.privacyTitle}
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {t.landing.privacy.map((item, index) => {
              const Icon = privacyIcons[index] ?? IconShield;
              return (
                <div key={item.title} className="rounded-xl border border-white/10 bg-white/5 p-5">
                  <Icon size={22} className="text-emerald-300" />
                  <h3 className="mt-3 font-semibold">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-navy-100">{item.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl space-y-8 px-4 py-16 sm:px-6">
        <SectionTitle id={LANDING_SECTIONS.pricing} title={t.landing.pricingTitle} lead={t.landing.pricingNote} />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {t.landing.plans.map((plan) => (
            <Card key={plan.name} className={cx('flex flex-col p-6', plan.available ? 'ring-2 ring-emerald-600' : 'bg-slate-50')}>
              <div className="flex flex-col items-start gap-2">
                <Badge className={plan.available ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : undefined}>{plan.status}</Badge>
                <h3 className="font-semibold text-slate-900">{plan.name}</h3>
              </div>
              <p className={cx('mt-3 text-2xl font-semibold tracking-tight', plan.available ? 'text-slate-900' : 'text-slate-500')}>{plan.price}</p>
              <ul className="mt-4 space-y-2 text-sm">
                {plan.features.map((feature) => (
                  <li key={feature} className={cx('flex items-start gap-2', plan.available ? 'text-slate-700' : 'text-slate-500')}>
                    <IconCheck size={16} className={cx('mt-0.5 shrink-0', plan.available ? 'text-emerald-700' : 'text-slate-400')} />
                    {feature}
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-6">
                {plan.available ? (
                  <ButtonLink to={ROUTES.import} variant="primary" className="w-full">
                    {t.landing.planCta}
                  </ButtonLink>
                ) : (
                  <Button disabled className="w-full">
                    {t.common.notAvailable}
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section className="bg-slate-50">
        <div className="mx-auto max-w-3xl space-y-6 px-4 py-16 sm:px-6">
          <h2 id={LANDING_SECTIONS.faq} className="scroll-mt-24 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            {t.landing.faqTitle}
          </h2>
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {t.landing.faq.map((item) => (
              <details key={item.q} className="group px-5 py-4">
                <summary className="cursor-pointer list-none font-medium text-slate-900 [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-4">
                    {item.q}
                    <span className="text-slate-400 transition-transform group-open:rotate-45" aria-hidden="true">
                      +
                    </span>
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{item.a}</p>
              </details>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 pt-4">
            <ButtonLink to={ROUTES.import} variant="primary">
              {t.landing.ctaAnalyze}
            </ButtonLink>
            <Button onClick={demo.load} disabled={demo.loading}>
              {t.landing.ctaDemo}
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
