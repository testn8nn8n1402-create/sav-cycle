/**
 * Preferences kept on this device (localStorage). Only the interface language and, when the user
 * opts in, column mappings (header names, never cell values) are stored. Imported files and
 * results stay in memory and disappear with the tab.
 */

const PREFIX = 'parcelmargin.';

export type PreferenceKey = 'lang' | 'rememberMappings' | 'mappingPresets';

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readPreference(key: PreferenceKey): string | null {
  try {
    return storage()?.getItem(PREFIX + key) ?? null;
  } catch {
    return null;
  }
}

export function writePreference(key: PreferenceKey, value: string | null): void {
  try {
    const store = storage();
    if (!store) return;
    if (value === null) store.removeItem(PREFIX + key);
    else store.setItem(PREFIX + key, value);
  } catch {
    // Storage full or disabled (private mode): preferences are simply not kept.
  }
}

/** Removes every ParcelMargin preference from this device. */
export function clearPreferences(): void {
  try {
    const store = storage();
    if (!store) return;
    const keys: string[] = [];
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (key?.startsWith(PREFIX)) keys.push(key);
    }
    for (const key of keys) store.removeItem(key);
  } catch {
    // Nothing to clear.
  }
}
