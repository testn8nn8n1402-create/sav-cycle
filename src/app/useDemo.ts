import { useCallback, useState, type Dispatch } from 'react';
import { prepareDemo } from './demo';
import { saveTextFile } from './download';
import { navigate, ROUTES } from './router';
import { useAppState, type AppAction } from './state';
import { buildDemoDataset } from '../domain/demo/generate';

/** Generates the demo files in the browser and analyses them, as if imported by hand. */
export function loadDemoInto(dispatch: Dispatch<AppAction>): void {
  const demo = prepareDemo();
  dispatch({ type: 'loadDemo', orders: demo.orders, carrier: demo.carrier, settings: demo.settings, anomalies: demo.dataset.anomalies, result: demo.result });
}

/** Loads the demo files and opens the dashboard. */
export function useLoadDemo() {
  const { dispatch } = useAppState();
  const [loading, setLoading] = useState(false);
  const load = useCallback(() => {
    setLoading(true);
    // Let the button show its state before the (fast, synchronous) generation and analysis.
    setTimeout(() => {
      loadDemoInto(dispatch);
      setLoading(false);
      navigate(ROUTES.dashboard);
    }, 10);
  }, [dispatch]);
  return { load, loading };
}

/** Saves the two demo CSV files, to inspect them or import them by hand. */
export async function downloadDemoFiles(): Promise<void> {
  const dataset = buildDemoDataset();
  if ((await saveTextFile(dataset.orders.fileName, dataset.orders.text)) !== 'saved') return;
  // Browsers may block two downloads at once; the platform opens one confirmation at a time.
  await new Promise((resolve) => setTimeout(resolve, 300));
  await saveTextFile(dataset.carrier.fileName, dataset.carrier.text);
}
