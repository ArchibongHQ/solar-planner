/**
 * Solar Planner by ArchibongHQ — lazy data loading (E11).
 *
 * The mechanism the tabs use to load heavy data (help catalogue,
 * generator / builds / scenarios data) behind their tab instead of
 * in the first bundle: a dynamic `import()` with a loading state.
 *
 * Usage (Phase 3 tabs):
 *
 *   const scenarios = createLazyLoader(() => import('../data/scenarios.json'));
 *   // on tab open:
 *   const data = await scenarios.load();   // dynamic import, cached after the first load
 *   scenarios.status();                    // 'idle' | 'loading' | 'loaded' | 'error'
 *   scenarios.peek();                      // the loaded data, or null before it loads
 *
 * The loader caches the first successful import, so concurrent
 * loads share one import and later loads return instantly. A
 * failed import leaves the status at 'error' and the next load
 * retries — a failed tab load never poisons the loader.
 */

export type LazyStatus = 'idle' | 'loading' | 'loaded' | 'error';

export interface LazyLoader<T> {
  /** Load the module (dynamic import), cached after the first success. */
  load(): Promise<T>;
  /** Current state: idle before the first load, loading while the import is in flight. */
  status(): LazyStatus;
  /** The loaded data, or null before a successful load. */
  peek(): T | null;
}

/**
 * Wrap a dynamic `import()` of a JSON module (or any module with a
 * default export) in a cached loader with a loading state.
 */
export function createLazyLoader<T>(
  importer: () => Promise<{ default: T }>,
): LazyLoader<T> {
  let cached: T | null = null;
  let inFlight: Promise<T> | null = null;
  let status: LazyStatus = 'idle';

  return {
    load(): Promise<T> {
      if (cached != null) return Promise.resolve(cached);
      if (inFlight != null) return inFlight;
      status = 'loading';
      inFlight = importer()
        .then((mod) => {
          cached = mod.default;
          status = 'loaded';
          inFlight = null;
          return cached;
        })
        .catch((err: unknown) => {
          status = 'error';
          inFlight = null;
          throw err;
        });
      return inFlight;
    },
    status(): LazyStatus {
      return status;
    },
    peek(): T | null {
      return cached;
    },
  };
}

/**
 * One-shot dynamic import of a JSON module: the same shape the
 * loader wraps, for call sites that load once and need no state.
 */
export async function loadLazyJson<T>(
  importer: () => Promise<{ default: T }>,
): Promise<T> {
  const mod = await importer();
  return mod.default;
}
