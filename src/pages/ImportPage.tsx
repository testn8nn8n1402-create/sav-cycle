import type { ReactNode } from 'react';
import { useSaveAvailability } from '../app/download';
import { createCarrierFile, createOrdersFile, currencyOrigin, type FileKind, type FileSource } from '../app/files';
import { findPreset, forgetPreset } from '../app/presets';
import { navigate, ROUTES } from '../app/router';
import { FIELD_IDS, useAnalysisRunner, useAppState, useRememberMappings } from '../app/state';
import { downloadDemoFiles, useLoadDemo } from '../app/useDemo';
import { IconArrowRight, IconDownload, IconPlay } from '../components/icons';
import { Button, Card, Checkbox, Notice, PageHeader } from '../components/ui';
import {
  CARRIER_FIELDS,
  ORDER_FIELDS,
  carrierHasMatchKey,
  duplicateColumnAssignments,
  missingRequiredCarrierFields,
  missingRequiredOrderFields,
} from '../domain/mapping/fields';
import { useI18n } from '../i18n';
import { FileDropzone } from './import/FileDropzone';
import { FormatOptions } from './import/FormatOptions';
import { MappingEditor, PreviewTable } from './import/MappingEditor';
import { TaxSettingsPanel } from './import/TaxSettingsPanel';

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="flex items-center gap-3 text-lg font-semibold text-slate-900">
        <span className="flex size-7 items-center justify-center rounded-full bg-navy-950 text-sm font-semibold text-white">{number}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function ImportPage() {
  const { t } = useI18n();
  const { state, dispatch } = useAppState();
  const [remember, setRemember] = useRememberMappings();
  const runner = useAnalysisRunner();
  const demo = useLoadDemo();
  const canSave = useSaveAvailability() === 'available';
  const { orders, carrier } = state;

  const loadFile = (kind: FileKind, source: FileSource) => {
    if (kind === 'orders') {
      const preset = remember ? findPreset('orders', source.table.headers, FIELD_IDS.orders) : null;
      dispatch({ type: 'setOrdersFile', file: createOrdersFile(source, preset) });
    } else {
      const preset = remember ? findPreset('carrier', source.table.headers, FIELD_IDS.carrier) : null;
      dispatch({ type: 'setCarrierFile', file: createCarrierFile(source, preset) });
    }
  };

  const ordersProblems: string[] = [];
  if (orders) {
    if (missingRequiredOrderFields(orders.mapping).length > 0) ordersProblems.push(t.import.missingOrders);
    if (duplicateColumnAssignments(orders.mapping).length > 0) ordersProblems.push(t.import.duplicateColumns);
  }
  const carrierProblems: string[] = [];
  if (carrier) {
    if (missingRequiredCarrierFields(carrier.mapping).length > 0) carrierProblems.push(t.import.missingCarrier);
    if (!carrierHasMatchKey(carrier.mapping)) carrierProblems.push(t.import.missingKey);
    if (duplicateColumnAssignments(carrier.mapping).length > 0) carrierProblems.push(t.import.duplicateColumns);
  }
  const canRun = runner.ready && ordersProblems.length === 0 && carrierProblems.length === 0 && !runner.running;
  const analysed = state.result !== null && !state.stale;

  const run = async () => {
    if (await runner.run()) navigate(ROUTES.dashboard);
  };

  return (
    <div className="space-y-10">
      <PageHeader title={t.import.title} lead={t.import.lead} />

      {(!orders || !carrier || state.demo) && (
        <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-slate-900">{t.import.demoTitle}</p>
            <p className="mt-1 text-sm text-slate-600">{t.import.demoText}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={demo.load} disabled={demo.loading}>
              <IconPlay size={16} />
              {t.import.demoLoad}
            </Button>
            {canSave && (
              <Button onClick={() => void downloadDemoFiles()}>
                <IconDownload size={16} />
                {t.import.demoDownload}
              </Button>
            )}
          </div>
        </Card>
      )}

      <Step number={1} title={t.import.stepFiles}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FileDropzone
            title={t.import.ordersTitle}
            hint={t.import.ordersHint}
            source={orders?.source ?? null}
            onLoaded={(source) => loadFile('orders', source)}
            onRemove={() => dispatch({ type: 'clearFile', kind: 'orders' })}
          />
          <FileDropzone
            title={t.import.carrierTitle}
            hint={t.import.carrierHint}
            source={carrier?.source ?? null}
            onLoaded={(source) => loadFile('carrier', source)}
            onRemove={() => dispatch({ type: 'clearFile', kind: 'carrier' })}
          />
        </div>
      </Step>

      {(orders || carrier) && (
        <Step number={2} title={t.import.stepColumns}>
          <p className="-mt-2 text-sm text-slate-600">{t.import.mappingLead}</p>
          <Checkbox label={t.import.remember} checked={remember} onChange={setRemember} />
          {orders && (
            <Card className="space-y-5 p-5">
              <h3 className="font-semibold text-slate-900">{t.import.ordersTitle}</h3>
              {orders.presetApplied && (
                <Notice
                  tone="success"
                  action={
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        forgetPreset('orders', orders.source.table.headers);
                        dispatch({ type: 'setOrdersMapping', mapping: orders.suggested });
                      }}
                    >
                      {t.import.forget}
                    </Button>
                  }
                >
                  {t.import.presetApplied}
                </Notice>
              )}
              <MappingEditor fields={ORDER_FIELDS} labels={t.fields.orders} file={orders} onChange={(mapping) => dispatch({ type: 'setOrdersMapping', mapping })} />
              {ordersProblems.map((problem) => (
                <Notice key={problem} tone="warning">
                  {problem}
                </Notice>
              ))}
              <div>
                <h4 className="mb-3 text-sm font-semibold text-slate-900">{t.import.formatTitle}</h4>
                <FormatOptions
                  key={orders.source.fileName}
                  file={orders}
                  dateMapped={orders.mapping.orderDate !== undefined}
                  currencyMapped={orders.mapping.currency !== undefined}
                  currencyOrigin={{ origin: currencyOrigin(orders, carrier), other: 'carrier' }}
                  onChange={(patch) => dispatch({ type: 'setOrdersOptions', patch })}
                />
              </div>
              <details className="group">
                <summary className="cursor-pointer text-sm font-medium text-navy-700 hover:text-navy-900">{t.import.previewTitle}</summary>
                <div className="mt-3">
                  <PreviewTable file={orders} labels={t.fields.orders} />
                </div>
              </details>
            </Card>
          )}
          {carrier && (
            <Card className="space-y-5 p-5">
              <h3 className="font-semibold text-slate-900">{t.import.carrierTitle}</h3>
              {carrier.presetApplied && (
                <Notice
                  tone="success"
                  action={
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        forgetPreset('carrier', carrier.source.table.headers);
                        dispatch({ type: 'setCarrierMapping', mapping: carrier.suggested });
                      }}
                    >
                      {t.import.forget}
                    </Button>
                  }
                >
                  {t.import.presetApplied}
                </Notice>
              )}
              <MappingEditor fields={CARRIER_FIELDS} labels={t.fields.carrier} file={carrier} onChange={(mapping) => dispatch({ type: 'setCarrierMapping', mapping })} />
              {carrierProblems.map((problem) => (
                <Notice key={problem} tone="warning">
                  {problem}
                </Notice>
              ))}
              <div>
                <h4 className="mb-3 text-sm font-semibold text-slate-900">{t.import.formatTitle}</h4>
                <FormatOptions
                  key={carrier.source.fileName}
                  file={carrier}
                  dateMapped={carrier.mapping.date !== undefined}
                  currencyMapped={carrier.mapping.currency !== undefined}
                  currencyOrigin={{ origin: currencyOrigin(carrier, orders), other: 'orders' }}
                  onChange={(patch) => dispatch({ type: 'setCarrierOptions', patch })}
                  carrierName={{
                    visible: carrier.mapping.carrier === undefined,
                    value: carrier.options.defaultCarrierName,
                    onChange: (defaultCarrierName) => dispatch({ type: 'setCarrierOptions', patch: { defaultCarrierName } }),
                  }}
                />
              </div>
              <details className="group">
                <summary className="cursor-pointer text-sm font-medium text-navy-700 hover:text-navy-900">{t.import.previewTitle}</summary>
                <div className="mt-3">
                  <PreviewTable file={carrier} labels={t.fields.carrier} />
                </div>
              </details>
            </Card>
          )}
        </Step>
      )}

      {(orders || carrier) && (
        <Step number={3} title={t.import.stepSettings}>
          <Card className="p-5">
            <TaxSettingsPanel
              key={`${orders?.source.fileName ?? ''}|${carrier?.source.fileName ?? ''}|${state.demo ? 'demo' : ''}`}
              orders={orders}
              carrier={carrier}
              settings={state.settings}
              onChange={(settings, basisTouched) => dispatch({ type: 'setSettings', settings, basisTouched })}
            />
          </Card>
        </Step>
      )}

      <Card className="sticky bottom-3 z-10 flex flex-col gap-2 p-3 shadow-lg sm:bottom-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4">
        <div className="text-xs text-slate-700 sm:text-sm">
          <span aria-live="polite">
            {!runner.ready && t.import.needFiles}
            {runner.ready && runner.running && t.import.running}
            {runner.ready && !runner.running && runner.failed && <span className="font-medium text-red-700">{t.import.runError}</span>}
            {runner.ready && !runner.running && !runner.failed && state.result && (state.stale ? t.import.staleNotice : t.import.done(state.result.counts.orders, state.result.counts.lines))}
          </span>
          {analysed && (
            <button
              type="button"
              onClick={() => navigate(ROUTES.dashboard)}
              className="ml-1 font-medium text-emerald-800 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-emerald-600 sm:hidden"
            >
              {t.import.seeDashboard}
            </button>
          )}
        </div>
        <div className="flex gap-2">
          {analysed && (
            <Button className="max-sm:hidden" onClick={() => navigate(ROUTES.dashboard)}>
              {t.import.seeDashboard}
              <IconArrowRight size={16} />
            </Button>
          )}
          <Button variant="primary" size="lg" className="flex-1 sm:flex-none" onClick={() => void run()} disabled={!canRun}>
            <IconPlay size={16} />
            {runner.running ? t.import.running : t.import.run}
          </Button>
        </div>
      </Card>
    </div>
  );
}
