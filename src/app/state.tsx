import { createContext, useCallback, useContext, useMemo, useReducer, useState, type Dispatch, type ReactNode } from 'react';
import type { DemoAnomaly } from '../domain/demo/generate';
import { CARRIER_FIELDS, ORDER_FIELDS, type CarrierField, type ColumnMapping, type OrderField } from '../domain/mapping/fields';
import type { CarrierParseOptions, OrdersParseOptions } from '../domain/normalize/normalize';
import { defaultAnalysisSettings, runAnalysis } from '../domain/pipeline';
import type { AnalysisResult, AnalysisSettings, TaxBasis } from '../domain/types';
import {
  toCarrierImport,
  toOrdersImport,
  withCarrierMapping,
  withCurrencyFallback,
  withOptions,
  withOrdersMapping,
  type CarrierFile,
  type FileKind,
  type OrdersFile,
} from './files';
import { savePreset } from './presets';
import { readPreference, writePreference } from './storage';

/**
 * Application state. Everything lives in memory: closing or reloading the tab erases the files
 * and the results. Only the "remember mappings" choice is a preference kept on the device.
 */
export interface AppState {
  orders: OrdersFile | null;
  carrier: CarrierFile | null;
  settings: AnalysisSettings;
  /** Tax bases the user chose explicitly (otherwise they follow the header hints). */
  basisTouched: Record<FileKind, boolean>;
  result: AnalysisResult | null;
  /** True when files or settings changed after the last analysis. */
  stale: boolean;
  /** Deliberate anomalies of the demo files, when the demo is loaded. */
  demo: { anomalies: DemoAnomaly[] } | null;
  /** Currency shown by the dashboard, the simulator and the filters. */
  currency: string | null;
  rememberMappings: boolean;
}

export type AppAction =
  | { type: 'setOrdersFile'; file: OrdersFile }
  | { type: 'setCarrierFile'; file: CarrierFile }
  | { type: 'clearFile'; kind: FileKind }
  | { type: 'setOrdersMapping'; mapping: ColumnMapping<OrderField> }
  | { type: 'setCarrierMapping'; mapping: ColumnMapping<CarrierField> }
  | { type: 'setOrdersOptions'; patch: Partial<OrdersParseOptions> }
  | { type: 'setCarrierOptions'; patch: Partial<CarrierParseOptions> }
  | { type: 'setSettings'; settings: AnalysisSettings; basisTouched?: FileKind }
  | { type: 'setResult'; result: AnalysisResult }
  | { type: 'loadDemo'; orders: OrdersFile; carrier: CarrierFile; settings: AnalysisSettings; anomalies: DemoAnomaly[]; result: AnalysisResult }
  | { type: 'setCurrency'; currency: string }
  | { type: 'setRemember'; value: boolean }
  | { type: 'reset' };

function initialState(): AppState {
  return {
    orders: null,
    carrier: null,
    settings: defaultAnalysisSettings(),
    basisTouched: { orders: false, carrier: false },
    result: null,
    stale: false,
    demo: null,
    currency: null,
    rememberMappings: readPreference('rememberMappings') === '1',
  };
}

/** Pre-fills a tax basis from the header of the amount column ("Montant HT"), unless the user chose one. */
function withBasisHints(state: AppState): AppState {
  const basisFor = (kind: FileKind): TaxBasis => {
    if (state.basisTouched[kind]) return state.settings.tax[kind].basis;
    return state[kind]?.detected.taxBasisHint ?? 'unknown';
  };
  const orders = basisFor('orders');
  const carrier = basisFor('carrier');
  if (orders === state.settings.tax.orders.basis && carrier === state.settings.tax.carrier.basis) return state;
  return {
    ...state,
    settings: {
      ...state.settings,
      tax: {
        ...state.settings.tax,
        orders: { ...state.settings.tax.orders, basis: orders },
        carrier: { ...state.settings.tax.carrier, basis: carrier },
      },
    },
  };
}

/** A file that gives no currency of its own takes the other file's (see borrowedCurrency). */
function withCurrencyFallbacks(state: AppState): AppState {
  const orders = state.orders && withCurrencyFallback(state.orders, state.carrier);
  const carrier = state.carrier && withCurrencyFallback(state.carrier, state.orders);
  return orders === state.orders && carrier === state.carrier ? state : { ...state, orders, carrier };
}

/** Any change to the inputs makes the current result stale; a new file also ends the demo. */
function changed(state: AppState, next: Partial<AppState>, endsDemo = false): AppState {
  return withBasisHints(withCurrencyFallbacks({ ...state, ...next, stale: state.result !== null, demo: endsDemo ? null : state.demo }));
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'setOrdersFile':
      return changed(state, { orders: action.file }, true);
    case 'setCarrierFile':
      return changed(state, { carrier: action.file }, true);
    case 'clearFile':
      return changed(state, action.kind === 'orders' ? { orders: null } : { carrier: null }, true);
    case 'setOrdersMapping':
      return state.orders ? changed(state, { orders: withOrdersMapping(state.orders, action.mapping) }) : state;
    case 'setCarrierMapping':
      return state.carrier ? changed(state, { carrier: withCarrierMapping(state.carrier, action.mapping) }) : state;
    case 'setOrdersOptions':
      return state.orders ? changed(state, { orders: withOptions(state.orders, action.patch) }) : state;
    case 'setCarrierOptions':
      return state.carrier ? changed(state, { carrier: withOptions(state.carrier, action.patch) }) : state;
    case 'setSettings':
      return changed(state, {
        settings: action.settings,
        basisTouched: action.basisTouched ? { ...state.basisTouched, [action.basisTouched]: true } : state.basisTouched,
      });
    case 'setResult': {
      const keep = state.currency !== null && action.result.currencies.some((summary) => summary.currency === state.currency);
      return { ...state, result: action.result, stale: false, currency: keep ? state.currency : (action.result.currencies[0]?.currency ?? null) };
    }
    case 'loadDemo':
      return {
        ...state,
        orders: action.orders,
        carrier: action.carrier,
        settings: action.settings,
        basisTouched: { orders: true, carrier: true },
        result: action.result,
        stale: false,
        demo: { anomalies: action.anomalies },
        currency: action.result.currencies[0]?.currency ?? null,
      };
    case 'setCurrency':
      return { ...state, currency: action.currency };
    case 'setRemember':
      return { ...state, rememberMappings: action.value };
    case 'reset':
      return { ...initialState(), rememberMappings: state.rememberMappings };
  }
}

interface AppContextValue {
  state: AppState;
  dispatch: Dispatch<AppAction>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, undefined, initialState);
  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppState(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useAppState must be used inside <AppStateProvider>');
  return value;
}

/** Saves the "remember mappings" choice; turning it off keeps existing presets until erased. */
export function useRememberMappings(): [boolean, (value: boolean) => void] {
  const { state, dispatch } = useAppState();
  const set = useCallback(
    (value: boolean) => {
      writePreference('rememberMappings', value ? '1' : null);
      dispatch({ type: 'setRemember', value });
    },
    [dispatch],
  );
  return [state.rememberMappings, set];
}

/** Runs the analysis on the current files and settings (synchronously, after the UI has painted). */
export function useAnalysisRunner() {
  const { state, dispatch } = useAppState();
  const [running, setRunning] = useState(false);
  const [failed, setFailed] = useState(false);

  const run = useCallback(async (): Promise<boolean> => {
    const { orders, carrier, settings, rememberMappings } = state;
    if (!orders || !carrier) return false;
    setRunning(true);
    setFailed(false);
    await new Promise((resolve) => setTimeout(resolve, 20));
    try {
      const result = runAnalysis(toOrdersImport(orders), toCarrierImport(carrier), settings);
      dispatch({ type: 'setResult', result });
      if (rememberMappings && !state.demo) {
        savePreset('orders', orders.source.table.headers, orders.mapping);
        savePreset('carrier', carrier.source.table.headers, carrier.mapping);
      }
      return true;
    } catch (error) {
      console.error(error);
      setFailed(true);
      return false;
    } finally {
      setRunning(false);
    }
  }, [state, dispatch]);

  return { run, running, failed, ready: state.orders !== null && state.carrier !== null };
}

export const FIELD_IDS = {
  orders: ORDER_FIELDS.map((field) => field.id),
  carrier: CARRIER_FIELDS.map((field) => field.id),
};

/** Summary of the selected currency (falls back to the main currency of the result). */
export function useCurrencySummary() {
  const { state } = useAppState();
  const { result } = state;
  if (!result) return null;
  return result.currencies.find((summary) => summary.currency === state.currency) ?? result.currencies[0] ?? null;
}
