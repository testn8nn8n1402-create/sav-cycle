import { useCallback, useState } from 'react';
import { prepareDemo } from './demo';
import { downloadText } from './download';
import { navigate, ROUTES } from './router';
import { useAppState } from './state';
import { buildDemoDataset } from '../domain/demo/generate';

/** Loads the demo files (generated in the browser) and opens the dashboard. */
export function useLoadDemo() {
  const { dispatch } = useAppState();
  const [loading, setLoading] = useState(false);
  const load = useCallback(() => {
    setLoading(true);
    // Let the button show its state before the (fast, synchronous) generation and analysis.
    setTimeout(() => {
      const demo = prepareDemo();
      dispatch({ type: 'loadDemo', orders: demo.orders, carrier: demo.carrier, settings: demo.settings, anomalies: demo.dataset.anomalies, result: demo.result });
      setLoading(false);
      navigate(ROUTES.dashboard);
    }, 10);
  }, [dispatch]);
  return { load, loading };
}

/** Saves the two demo CSV files, to inspect them or import them by hand. */
export function downloadDemoFiles(): void {
  const dataset = buildDemoDataset();
  downloadText(dataset.orders.fileName, dataset.orders.text);
  setTimeout(() => downloadText(dataset.carrier.fileName, dataset.carrier.text), 300);
}
