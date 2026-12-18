import type { Analytics } from 'firebase/analytics';
import { getFirebaseServices } from './client';

type EventParams = Record<string, string | number | boolean>;

let analyticsPromise: Promise<Analytics | null> | null = null;
let logEventFn: ((analytics: Analytics, name: string, params?: EventParams) => void) | null = null;

export function initAnalytics(): Promise<Analytics | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (analyticsPromise) return analyticsPromise;

  const services = getFirebaseServices();
  if (!services || services.isEmulator || !services.measurementId) {
    analyticsPromise = Promise.resolve(null);
    return analyticsPromise;
  }

  analyticsPromise = import('firebase/analytics')
    .then(async (mod) => {
      const supported = await mod.isSupported().catch(() => false);
      if (!supported) return null;
      logEventFn = mod.logEvent as unknown as (
        analytics: Analytics,
        name: string,
        params?: EventParams
      ) => void;
      return mod.getAnalytics(services.app);
    })
    .catch(() => null);

  return analyticsPromise;
}

export function trackEvent(name: string, params?: EventParams): void {
  void initAnalytics().then((analytics) => {
    if (!analytics || !logEventFn) return;
    try {
      logEventFn(analytics, name, params);
    } catch {
      // Ad-blockers o políticas del navegador nunca deben afectar la UX
    }
  });
}
