/**
 * The build published as a private claude.ai page (`npm run build:artifact`, Vite mode "artifact").
 * That page runs in a sandboxed frame: navigation travels as plain `#name` hashes, files are saved
 * through the platform's `downloads` capability, and the platform can hand a little state back
 * after a new version of the page reloads it. The normal build never touches any of this.
 */
export const IN_ARTIFACT = import.meta.env.MODE === 'artifact';

interface HotModule {
  snapshot?: (take: () => unknown) => void;
  ready?: (start: (data: unknown) => void) => void;
  data?: unknown;
}

interface ClaudeRuntime {
  use?: (name: string) => Promise<unknown>;
  hot?: HotModule;
}

declare global {
  interface Window {
    /** Runtime injected by the claude.ai page that hosts the artifact build. */
    claude?: ClaudeRuntime;
  }
}

/** The platform runtime of the artifact page; undefined in the normal build. */
function runtime(): ClaudeRuntime | undefined {
  return IN_ARTIFACT && typeof window !== 'undefined' ? window.claude : undefined;
}

/** Resolves a platform capability, or null when this view cannot run it. */
export function requestCapability(name: string): Promise<unknown> {
  const use = runtime()?.use;
  if (typeof use !== 'function') return Promise.resolve(null);
  try {
    return use(name).catch(() => null);
  } catch {
    return Promise.resolve(null);
  }
}

/** What survives a new version of the page: plain JSON, never the content of imported files. */
export interface KeptState {
  demo: boolean;
}

/** Hands the platform the state to give back when a new version reloads the page. */
export function keepAcrossVersions(take: () => KeptState): void {
  try {
    runtime()?.hot?.snapshot?.(take);
  } catch {
    // Optional convenience: the page works the same without it.
  }
}

/** Calls `restore` with the state kept before the reload, if any. */
export function whenRestored(restore: (kept: KeptState) => void): void {
  const hot = runtime()?.hot;
  if (!hot) return;
  const start = (data: unknown) => restore({ demo: typeof data === 'object' && data !== null && (data as { demo?: unknown }).demo === true });
  try {
    if (typeof hot.ready === 'function') hot.ready(start);
    else start(hot.data);
  } catch {
    // Same as above: nothing to restore.
  }
}
