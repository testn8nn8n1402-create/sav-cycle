import { describe, expect, it } from 'vitest';
import { LANDING_SECTIONS, pathFromHash, routeHash, ROUTES } from './router';

/** Names claude.ai keeps for itself in the address of an artifact page. */
const RESERVED = ['settings', 'sidebar', 'customize', 'upgrade', 'downloads'];

describe('artifact build routing (#name)', () => {
  it('gives every route a plain #name and reads it back', () => {
    for (const path of Object.values(ROUTES)) expect(pathFromHash(`#${routeHash(path)}`)).toBe(path);
    expect(routeHash(ROUTES.home)).toBe('');
    expect(routeHash(ROUTES.dashboard)).toBe('dashboard');
    expect(routeHash('/app')).toBe('import');
    expect(routeHash('/app/orders/')).toBe('orders');
  });

  it('uses only names the host passes on, none of them reserved', () => {
    const names = [...Object.values(ROUTES).map(routeHash), ...Object.values(LANDING_SECTIONS)].filter(Boolean);
    for (const name of names) {
      expect(name).toMatch(/^[a-z0-9-]+$/);
      expect(RESERVED).not.toContain(name);
      expect(name.startsWith('comment-')).toBe(false);
    }
  });

  it('keeps landing anchors, the skip link target and unknown names on the landing page', () => {
    for (const id of Object.values(LANDING_SECTIONS)) expect(pathFromHash(`#${id}`)).toBe(ROUTES.home);
    expect(pathFromHash('')).toBe(ROUTES.home);
    expect(pathFromHash('#')).toBe(ROUTES.home);
    expect(pathFromHash('#main')).toBe(ROUTES.home);
    expect(pathFromHash('#app')).toBe(ROUTES.home);
    expect(pathFromHash('#nope')).toBe(ROUTES.home);
  });
});
