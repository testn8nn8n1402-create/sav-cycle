import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react';

/**
 * Minimal client-side router on the History API (no dependency). Deep links such as
 * /app/dashboard need the host to serve index.html for unknown paths ("SPA fallback");
 * the Vite dev and preview servers do it out of the box.
 */

const NAVIGATION_EVENT = 'parcelmargin:navigate';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  window.addEventListener(NAVIGATION_EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(NAVIGATION_EVENT, onChange);
  };
}

const currentPath = () => normalizePath(window.location.pathname);

export function normalizePath(path: string): string {
  if (path.length > 1 && path.endsWith('/')) return path.slice(0, -1);
  return path || '/';
}

/** Current pathname, re-rendering on navigation. */
export function usePathname(): string {
  return useSyncExternalStore(subscribe, currentPath, () => '/');
}

export function navigate(to: string, options: { replace?: boolean } = {}): void {
  const [path = '/', hash] = to.split('#');
  const samePath = normalizePath(path) === currentPath();
  if (options.replace) window.history.replaceState(null, '', to);
  else window.history.pushState(null, '', to);
  window.dispatchEvent(new Event(NAVIGATION_EVENT));
  if (hash) {
    requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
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
  return <a href={to} onClick={handleClick} {...rest} />;
}

export const ROUTES = {
  home: '/',
  import: '/app/import',
  dashboard: '/app/dashboard',
  orders: '/app/orders',
  controls: '/app/controls',
  simulator: '/app/simulator',
  privacy: '/app/privacy',
} as const;
