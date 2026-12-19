/**
 * Chart colours. Validated with the dataviz palette validator (light mode, white surface):
 * - charged vs cost: all checks pass;
 * - cost composition (base, fuel, surcharges, returns): no failure; fuel and returns have a
 *   contrast warning, so every chart also has a table view and values are never colour-only.
 * Colours follow the entity (a category keeps its colour whatever the filter).
 */
export const SERIES = {
  charged: '#059669',
  cost: '#1d4ed8',
  net: '#1d4ed8',
} as const;

export const CATEGORY_COLORS = {
  base: '#1d4ed8',
  fuel: '#f47230',
  surcharge: '#6a4ce2',
  return: '#f2a600',
  unclassified: '#9ca3af',
} as const;

export const CHROME = {
  surface: '#ffffff',
  grid: '#e7e7e7',
  axis: '#c2c2c2',
  tick: '#475569',
  reference: '#64748b',
  cursor: '#f1f5f9',
} as const;

export const AXIS_TICK = { fill: CHROME.tick, fontSize: 12 } as const;
