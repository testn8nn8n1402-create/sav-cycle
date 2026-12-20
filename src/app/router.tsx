import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react';
import { IN_ARTIFACT } from './host';

/**
 * Minimal client-side router (no dependency).
 *
 * Normal build: History API paths. Deep links such as /app/dashboard need the host to serve
 * index.html for unknown paths ("SPA fallback"); the Vite dev and preview servers do it out of the box.
 *
 * Artifact build (private claude.ai page): the frame passes nothing but a plain `#name`, so each
 * route travels as one (#dashboard). Any other name is an anchor of the landing page (#faq).
 */

export const ROUTES = {
  home: '/',
  import: '/app/import',
  dashboard: '/app/dashboard',
  orders: '/app/orders',
  controls: '/app/controls',
  simulator: '/app/simulator',
  privacy: '/app/privacy',
} as const;

/** Anchor ids of the landing sections. In the artifact build they share the hash with the routes. */
export const LANDING_SECTIONS = {
  how: 'how',
  calculator: 'calculator',
  privacy: 'data-privacy',
  pricing: 'pricing',
  faq: 'faq',
} as const;

const APP_PREFIX = '/app/';

/** Artifact build: the `#name` of a route ('' for the landing page). */
export function routeHash(path: string): string {
  const normalized = normalizePath(path);
  if (normalized === '/app') return 'import';
  return normalized.startsWith(APP_PREFIX) ? normalized.slice(APP_PREFIX.length) : '';
}

const ROUTE_NAMES: ReadonlySet<string> = new Set(Object.values(ROUTES).map(routeHash).filter(Boolean));

/** Artifact build: the route a hash names; any other name stays on the landing page. */
export function pathFromHash(hash: string): string {
  const name = hash.startsWith('#') ? hash.slice(1) : hash;
  return ROUTE_NAMES.has(name) ? APP_PREFIX + name : ROUTES.home;
}

const NAVIGATION_EVENT = 'parcelmargin:navigate';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  window.addEventListener('hashchange', onChange);
  window.addEventListener(NAVIGATION_EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener('hashchange', onChange);
    window.removeEventListener(NAVIGATION_EVENT, onChange);
  };
}

const currentPath = () => (IN_ARTIFACT ? pathFromHash(window.location.hash) : normalizePath(window.location.pathname));

export function normalizePath(path: string): string {
  if (path.length > 1 && path.endsWith('/')) return path.slice(0, -1);
  return path || '/';
}

/** Current pathname, re-rendering on navigation. */
export function usePathname(): string {
  return useSyncExternalStore(subscribe, currentPath, () => '/');
}

/** The href of a link: the path itself, or its `#name` in the artifact build. */
export function hrefFor(to: string): string {
  if (!IN_ARTIFACT) return to;
  const [path = '/', anchor = ''] = to.split('#');
  return `#${routeHash(path) || anchor}`;
}

export function navigate(to: string, options: { replace?: boolean } = {}): void {
  const [path = '/', anchor] = to.split('#');
  const samePath = normalizePath(path) === currentPath();
  if (IN_ARTIFACT) {
    // Only the fragment may change in the sandboxed frame (no pushState path).
    if (options.replace) window.location.replace(hrefFor(to));
    else window.location.hash = hrefFor(to);
  } else if (options.replace) window.history.replaceState(null, '', to);
  else window.history.pushState(null, '', to);
  window.dispatchEvent(new Event(NAVIGATION_EVENT));
  if (anchor) {
    requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  } else if (!samePath) {
    window.scrollTo({ top: 0 });
  }
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to: string };

/** Anchor that navigates without reloading the page (modifier keys keep the browser behaviour). */
export function Link({ to, onClick, ...rest }: LinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (rest.target && rest.target !== '_self') return;
    event.preventDefault();
    navigate(to);
  };
  return <a href={hrefFor(to)} onClick={handleClick} {...rest} />;
}

/**
 * "Skip to content" link: moves the focus to <main id="main"> without touching the address,
 * whose hash is a route in the artifact build.
 */
export function SkipLink({ label }: { label: string }) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    const main = document.getElementById('main');
    if (!main) return;
    event.preventDefault();
    main.focus();
    main.scrollIntoView({ block: 'start' });
  };
  return (
    <a href="#main" onClick={handleClick} className="sr-only z-50 rounded bg-white px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
      {label}
    </a>
  );
}
