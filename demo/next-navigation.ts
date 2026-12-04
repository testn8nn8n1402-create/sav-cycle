import { navigate } from "./router";

/** Remplace next/navigation dans la démo. */
export function useRouter() {
  return { push: navigate, replace: navigate, back() {}, refresh() {}, prefetch() {} };
}
