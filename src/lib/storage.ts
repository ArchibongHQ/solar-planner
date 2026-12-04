/**
 * localStorage behind a guard: where storage is blocked (cookies or
 * storage disabled, a sandboxed iframe, Safari private-mode quota),
 * a read or write throws — and a throw during mount blanks the app.
 * Reads fall back to an in-memory value, writes to an in-memory
 * store, so the app keeps working and the preference lasts the
 * session instead of crashing it.
 */

const memoryStore = new Map<string, string>();

function storageAvailable(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

/** Read a value: localStorage when it works, the in-memory store otherwise. */
export function storageGet(key: string): string | null {
  if (storageAvailable()) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      // Blocked storage — fall through to the memory store.
    }
  }
  return memoryStore.get(key) ?? null;
}

/** Write a value: localStorage when it works, the in-memory store otherwise. */
export function storageSet(key: string, value: string): void {
  if (storageAvailable()) {
    try {
      window.localStorage.setItem(key, value);
      return;
    } catch {
      // Blocked storage — fall through to the memory store.
    }
  }
  memoryStore.set(key, value);
}
