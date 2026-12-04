/** Mini routeur en mémoire pour la démo autonome (une seule page HTML). */
type Listener = () => void;

let current = "/";
const listeners = new Set<Listener>();

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function getLocation(): string {
  return current;
}

export function pathname(): string {
  return current.split("?")[0];
}

export function query(): string {
  return current.split("?")[1] ?? "";
}

export function navigate(to: string) {
  current = to.startsWith("/") ? to : `/${to}`;
  listeners.forEach((l) => l());
  try {
    window.scrollTo({ top: 0 });
  } catch {
    /* ignore */
  }
}

/** Change les paramètres sans remonter la page (pas de notification). */
export function replaceQuery(qs: string) {
  current = pathname() + (qs ? `?${qs}` : "");
}
