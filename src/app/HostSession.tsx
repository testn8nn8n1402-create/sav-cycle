import { useEffect, useRef } from 'react';
import { keepAcrossVersions, whenRestored } from './host';
import { useAppState } from './state';
import { loadDemoInto } from './useDemo';

/**
 * Artifact build only: a new version of the page reloads it for whoever has it open. The demo
 * comes back by itself; imported files do not (their content is never handed to the platform).
 */
export function HostSession(): null {
  const { state, dispatch } = useAppState();
  const latest = useRef(state);

  useEffect(() => {
    latest.current = state;
  });

  useEffect(() => {
    keepAcrossVersions(() => ({ demo: latest.current.demo !== null }));
    whenRestored((kept) => {
      const { orders, carrier } = latest.current;
      if (kept.demo && !orders && !carrier) loadDemoInto(dispatch);
    });
  }, [dispatch]);

  return null;
}
