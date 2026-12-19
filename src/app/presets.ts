import { headerSignature } from '../domain/mapping/headers';
import type { ColumnMapping } from '../domain/mapping/fields';
import { readPreference, writePreference } from './storage';
import type { FileKind } from './files';

/**
 * Column mappings remembered on this device, only when the user opts in. A preset stores the
 * header NAMES chosen for each field — never cell values — keyed by the file's header signature,
 * so that the next export with the same columns is mapped instantly.
 */

const MAX_PRESETS = 20;

interface StoredPreset {
  kind: FileKind;
  columns: Record<string, string>;
  savedAt: number;
}

type PresetStore = Record<string, StoredPreset>;

function presetKey(kind: FileKind, headers: readonly string[]): string {
  return `${kind}:${headerSignature(headers)}`;
}

function readStore(): PresetStore {
  const raw = readPreference('mappingPresets');
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const store: PresetStore = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const entry = value as Partial<StoredPreset>;
      if ((entry.kind !== 'orders' && entry.kind !== 'carrier') || !entry.columns || typeof entry.columns !== 'object') continue;
      const columns: Record<string, string> = {};
      for (const [field, header] of Object.entries(entry.columns)) if (typeof header === 'string') columns[field] = header;
      store[key] = { kind: entry.kind, columns, savedAt: typeof entry.savedAt === 'number' ? entry.savedAt : 0 };
    }
    return store;
  } catch {
    return {};
  }
}

function writeStore(store: PresetStore): void {
  const entries = Object.entries(store).sort((a, b) => b[1].savedAt - a[1].savedAt).slice(0, MAX_PRESETS);
  writePreference('mappingPresets', entries.length === 0 ? null : JSON.stringify(Object.fromEntries(entries)));
}

/** Mapping remembered for files with exactly these headers, if any. */
export function findPreset<F extends string>(kind: FileKind, headers: readonly string[], fields: readonly F[]): ColumnMapping<F> | null {
  const entry = readStore()[presetKey(kind, headers)];
  if (!entry || entry.kind !== kind) return null;
  const mapping: ColumnMapping<F> = {};
  for (const field of fields) {
    const header = entry.columns[field];
    if (header === undefined) continue;
    const index = headers.indexOf(header);
    if (index >= 0) mapping[field] = index;
  }
  return Object.keys(mapping).length > 0 ? mapping : null;
}

export function savePreset<F extends string>(kind: FileKind, headers: readonly string[], mapping: ColumnMapping<F>): void {
  const columns: Record<string, string> = {};
  for (const [field, index] of Object.entries(mapping) as Array<[string, number | undefined]>) {
    if (index === undefined) continue;
    const header = headers[index];
    if (header !== undefined) columns[field] = header;
  }
  const store = readStore();
  store[presetKey(kind, headers)] = { kind, columns, savedAt: Date.now() };
  writeStore(store);
}

export function forgetPreset(kind: FileKind, headers: readonly string[]): void {
  const store = readStore();
  delete store[presetKey(kind, headers)];
  writeStore(store);
}
