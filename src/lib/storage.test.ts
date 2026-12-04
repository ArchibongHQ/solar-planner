// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { storageGet, storageSet } from './storage';

/** A localStorage that throws on every read and write, like a browser
    with storage blocked (sandboxed iframe, Safari private mode,
    cookies/storage disabled). */
const throwingStorage = {
  getItem: (): string | null => {
    throw new Error('storage blocked');
  },
  setItem: (): void => {
    throw new Error('storage blocked');
  },
  removeItem: (): void => {},
  clear: (): void => {},
  key: (): string | null => null,
  length: 0,
};

describe('guarded storage (finding A4)', () => {
  // jsdom's localStorage is an own data property of window, so
  // deleting a shadow would delete the real one too — restore it
  // by value instead.
  const realLocalStorage = window.localStorage;

  afterEach(() => {
    Object.defineProperty(window, 'localStorage', {
      value: realLocalStorage,
      configurable: true,
    });
    window.localStorage.clear();
  });

  it('reads and writes through localStorage when it works', () => {
    storageSet('solar-planner-theme', 'dark');
    expect(window.localStorage.getItem('solar-planner-theme')).toBe('dark');
    expect(storageGet('solar-planner-theme')).toBe('dark');
  });

  it('falls back to memory when localStorage throws', () => {
    // A spyOn does not work here: jsdom hands out a fresh Storage
    // wrapper per access, so a spy lands on a stale instance. Shadow
    // window.localStorage itself instead.
    const realStorage = window.localStorage;
    Object.defineProperty(window, 'localStorage', {
      value: throwingStorage,
      configurable: true,
    });
    storageSet('a4-key', 'a4-value');
    expect(storageGet('a4-key')).toBe('a4-value');
    // The write went to memory, not to real storage — the stub was
    // really consulted, so this is not a vacuous pass.
    expect(realStorage.getItem('a4-key')).toBeNull();
    expect(storageGet('a4-missing')).toBeNull();
  });
});
