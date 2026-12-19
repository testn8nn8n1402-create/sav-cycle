/**
 * Writes the demo CSV files to samples/ so they can be imported by hand in the app
 * (the "Démo" button generates the same files directly in the browser).
 *
 *   npm run demo:generate
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDemoDataset } from '../src/domain/demo/generate';

const samplesDir = fileURLToPath(new URL('../samples/', import.meta.url));
mkdirSync(samplesDir, { recursive: true });

const dataset = buildDemoDataset();
for (const file of [dataset.orders, dataset.carrier]) {
  writeFileSync(join(samplesDir, file.fileName), file.text, 'utf8');
  const rows = file.text.trimEnd().split('\r\n').length - 1;
  console.log(`samples/${file.fileName}: ${rows} lignes de données`);
}
console.log(`${dataset.truth.length} commandes fictives, ${dataset.anomalies.length} types d'anomalies volontaires.`);
