import { describe, expect, it } from 'vitest';
import { createLazyLoader, loadLazyJson } from './lazyData';

describe('lazy data loading (E11)', () => {
  it('dynamic-imports a JSON module behind a loading state', async () => {
    const loader = createLazyLoader(() => import('../data/generators.json'));
    expect(loader.status()).toBe('idle');
    expect(loader.peek()).toBeNull();
    const loading = loader.load();
    expect(loader.status()).toBe('loading');
    const data = await loading;
    expect(loader.status()).toBe('loaded');
    expect(Array.isArray((data as { generators: unknown[] }).generators)).toBe(true);
    expect((data as { generators: unknown[] }).generators.length).toBeGreaterThan(0);
    expect(loader.peek()).toBe(data);
  });

  it('caches the first import: concurrent and later loads share one import', async () => {
    let calls = 0;
    const loader = createLazyLoader(() => {
      calls += 1;
      return import('../data/generators.json');
    });
    const [a, b] = await Promise.all([loader.load(), loader.load()]);
    expect(a).toBe(b);
    expect(calls).toBe(1);
    await loader.load();
    expect(calls).toBe(1);
  });

  it('a failed import reports error and the next load retries', async () => {
    let calls = 0;
    const loader = createLazyLoader(() => {
      calls += 1;
      if (calls === 1) return Promise.reject(new Error('import failed'));
      return import('../data/generators.json');
    });
    await expect(loader.load()).rejects.toThrow(/import failed/);
    expect(loader.status()).toBe('error');
    expect(loader.peek()).toBeNull();
    const data = await loader.load();
    expect(loader.status()).toBe('loaded');
    expect((data as { generators: unknown[] }).generators.length).toBeGreaterThan(0);
  });

  it('loadLazyJson loads a module in one shot', async () => {
    const data = await loadLazyJson(() => import('../data/generators.json'));
    expect((data as { generators: unknown[] }).generators.length).toBeGreaterThan(0);
  });
});
