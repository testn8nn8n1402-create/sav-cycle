import { parseCsvText } from '../domain/csv/parse';
import { buildDemoDataset, DEMO_SETTINGS, type DemoDataset } from '../domain/demo/generate';
import { runAnalysis } from '../domain/pipeline';
import type { AnalysisResult, AnalysisSettings } from '../domain/types';
import { createCarrierFile, createOrdersFile, toCarrierImport, toOrdersImport, type CarrierFile, type OrdersFile } from './files';

export interface DemoState {
  dataset: DemoDataset;
  orders: OrdersFile;
  carrier: CarrierFile;
  settings: AnalysisSettings;
  result: AnalysisResult;
}

const byteLength = (text: string) => new TextEncoder().encode(text).length;

/**
 * Builds the demo exactly as if the two generated CSV files had been imported by hand:
 * same parser, same automatic column mapping and format detection, same engine.
 */
export function prepareDemo(): DemoState {
  const dataset = buildDemoDataset();
  const ordersTable = parseCsvText(dataset.orders.text);
  const carrierTable = parseCsvText(dataset.carrier.text);
  if (!ordersTable.ok || !carrierTable.ok) throw new Error('Demo files could not be parsed');
  const orders = createOrdersFile(
    { fileName: dataset.orders.fileName, size: byteLength(dataset.orders.text), encoding: 'utf-8', table: ordersTable.table },
    null,
  );
  const carrier = createCarrierFile(
    { fileName: dataset.carrier.fileName, size: byteLength(dataset.carrier.text), encoding: 'utf-8', table: carrierTable.table },
    null,
  );
  const settings = structuredClone(DEMO_SETTINGS);
  const result = runAnalysis(toOrdersImport(orders), toCarrierImport(carrier), settings);
  return { dataset, orders, carrier, settings, result };
}
