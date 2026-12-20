import { useSyncExternalStore } from 'react';
import { IN_ARTIFACT, requestCapability } from './host';

/**
 * Saving files produced in the browser (no network request).
 *
 * Normal build: a local blob URL and an <a download>. Artifact build: the sandboxed frame refuses
 * that, so the file goes to the platform's `downloads` capability, which asks the viewer to confirm.
 * There the export buttons stay hidden until the capability answers, and for good if it cannot save.
 */

export type SaveAvailability = 'pending' | 'available' | 'unavailable';
export type SaveOutcome = 'saved' | 'declined' | 'busy' | 'unavailable' | 'failed';
/** Outcomes worth a message (the viewer knows they declined). */
export type SaveProblem = Exclude<SaveOutcome, 'saved' | 'declined'>;

interface HostDownloads {
  save(request: { filename: string; data: string }): Promise<unknown>;
}

let availability: SaveAvailability = IN_ARTIFACT ? 'pending' : 'available';
let hostDownloads: HostDownloads | null = null;
let problem: SaveProblem | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setAvailability(next: SaveAvailability): void {
  availability = next;
  emit();
}

function isHostDownloads(value: unknown): value is HostDownloads {
  return typeof value === 'object' && value !== null && typeof (value as { save?: unknown }).save === 'function';
}

/** Artifact build: asks the platform for the `downloads` capability (it answers later, or never). */
export function connectHostDownloads(): void {
  if (!IN_ARTIFACT) return;
  void requestCapability('downloads').then((api) => {
    hostDownloads = isHostDownloads(api) ? api : null;
    setAvailability(hostDownloads ? 'available' : 'unavailable');
  });
}

/** Whether this view can save files; export buttons show only when it is 'available'. */
export function useSaveAvailability(): SaveAvailability {
  return useSyncExternalStore(subscribe, () => availability, () => availability);
}

/** The last save that failed, for a message; null once dismissed. */
export function useSaveProblem(): SaveProblem | null {
  return useSyncExternalStore(subscribe, () => problem, () => problem);
}

export function dismissSaveProblem(): void {
  problem = null;
  emit();
}

function report(outcome: SaveOutcome): SaveOutcome {
  if (outcome === 'unavailable') availability = 'unavailable';
  problem = outcome === 'saved' || outcome === 'declined' ? null : outcome;
  emit();
  return outcome;
}

/** Maps a rejection of the platform's `save` to an outcome (unknown codes count as unavailable). */
export function saveOutcomeOf(error: unknown): SaveOutcome {
  const code = typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;
  switch (code) {
    case 'declined':
      return 'declined';
    case 'rate_limited':
      return 'busy';
    case 'rejected_extension':
    case 'extension_not_enabled':
    case 'too_large':
    case 'bad_request':
    case 'transform_error':
      return 'failed';
    default:
      return 'unavailable';
  }
}

function browserDownload(fileName: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Saves text as a file. Call it straight from the click handler: the platform may then skip its
 * confirmation for a small file. Resolves with the outcome; problems are also reported for a message.
 */
export async function saveTextFile(fileName: string, content: string, mimeType = 'text/csv;charset=utf-8'): Promise<SaveOutcome> {
  if (!IN_ARTIFACT) {
    browserDownload(fileName, content, mimeType);
    return report('saved');
  }
  if (!hostDownloads) return report('unavailable');
  try {
    await hostDownloads.save({ filename: fileName, data: content });
    return report('saved');
  } catch (error) {
    return report(saveOutcomeOf(error));
  }
}

/** Local date as YYYY-MM-DD, for file names. */
export function todayStamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
