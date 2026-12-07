import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Demo only: short waits where the real product would call a server, so loaders and busy buttons behave as they
 * will against the real API. Turn this off (or replace the waits with the API calls) and everything resolves at once.
 */
export const SIMULATE_LATENCY = true;

/** Base wait per kind of action, in ms; each run varies by about ±20% so it doesn't feel mechanical. */
export const LATENCY = {
  signIn: 1000,
  approve: 700,
  save: 800,
  export: 1000,
  runNow: 1300,
  /** Opening FAS, switching franchise, changing dates. */
  load: 750,
  /** Opening a bill. */
  bill: 550,
  /** Opening an invoice PDF. */
  pdf: 900,
} as const;

export const latency = (base: number) => (SIMULATE_LATENCY ? Math.round(base * (0.8 + Math.random() * 0.4)) : 0);

export const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * True while a simulated fetch for `key` is in flight: on first show and each time `key` changes. It turns true in
 * the same render the key changes, so old content never flashes before the skeleton. A null key never loads.
 */
export function useSimulatedLoad(key: string | null | undefined, base: number): boolean {
  const [doneKey, setDoneKey] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (key == null || !SIMULATE_LATENCY) return undefined;
    const t = setTimeout(() => setDoneKey(key), latency(base));
    return () => clearTimeout(t);
  }, [key, base]);
  return SIMULATE_LATENCY && key != null && doneKey !== key;
}

/**
 * A button's server round trip: `run(id, base, action)` marks `id` busy, waits, then does the action. Only that
 * button shows its spinner and is disabled, so it can't be sent twice; the rest of the screen stays usable.
 */
export function useBusy() {
  const [busy, setBusy] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    // Set on every mount: React may mount, unmount and mount again in development.
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const run = useCallback(async (id: string, base: number, action: () => void | Promise<void>) => {
    setBusy(id);
    try {
      await wait(latency(base));
      await action();
    } finally {
      if (mounted.current) setBusy(null);
    }
  }, []);
  return { busy, run };
}
