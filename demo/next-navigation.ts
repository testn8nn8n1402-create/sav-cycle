import { useSyncExternalStore } from "react";
import { navigate, pathname, subscribe } from "./router";

/** Remplace next/navigation dans la démo. */
export function useRouter() {
  return { push: navigate, replace: navigate, back() {}, refresh() {}, prefetch() {} };
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, pathname);
}
