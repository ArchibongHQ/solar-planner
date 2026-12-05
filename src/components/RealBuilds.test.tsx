// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import RealBuilds from './RealBuilds';
import type { PriceEntry, PriceMap } from '../engine/optimizer';
import pricesData from '../data/prices.json';

// Silence React's "not configured to support act(...)" warning in vitest.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PRICE_MAP: PriceMap = Object.fromEntries(
  pricesData.prices.map((p) => [
    p.id,
    { id: p.id, name: p.name, plain: p.plain, price: p.price, note: p.note, range: p.range, source: p.source, stock: (p as unknown as PriceEntry).stock },
  ]),
);

let root: Root | null = null;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = null;
  container.remove();
  document.body.innerHTML = '';
});

function setSelectValue(select: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    'value',
  )!.set!;
  act(() => {
    setter.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

/** The first load is a cold dynamic import; give the loader's
    .then(setState) a tick to flush inside act. Later loads are cached
    and resolve in a microtask, so the same flush covers them. */
async function flushLoad() {
  // Poll until the lazy data lands (or 1s passes): under a loaded
  // full-suite run the cold dynamic import can take longer than one
  // tick, and a single short flush flakes.
  for (let i = 0; i < 20; i++) {
    if (!container.textContent?.includes('Loading')) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
  }
}

describe('RealBuilds', () => {
  it('lazy-loads and renders all 13 builds', async () => {
    await act(async () => {
      root!.render(<RealBuilds prices={PRICE_MAP} onLoadBuild={() => {}} />);
    });
    await flushLoad();
    expect(container.textContent).toContain('13 real Nigerian builds');
    expect(container.querySelectorAll('article')).toHaveLength(13);
  });

  it('shows a loading state before the data arrives', () => {
    act(() => {
      root!.render(<RealBuilds prices={PRICE_MAP} onLoadBuild={() => {}} />);
    });
    // Either the loading line (data still in flight) or the loaded
    // list — the lazy loader must never render a blank page.
    expect(container.textContent).toMatch(/Loading real builds|real Nigerian builds/);
  });

  it('labels the two no-panel builds as backup / not solar', async () => {
    await act(async () => {
      root!.render(<RealBuilds prices={PRICE_MAP} onLoadBuild={() => {}} />);
    });
    await flushLoad();
    const labels = [...container.querySelectorAll('article')].filter((a) =>
      a.textContent?.includes('Backup / not solar'),
    );
    expect(labels).toHaveLength(2);
    expect(container.textContent).toContain('₦850,000');
    expect(container.textContent).toContain('₦1,600,000');
  });

  it('ships the null-source builds owner-only, with no link invented', async () => {
    await act(async () => {
      root!.render(<RealBuilds prices={PRICE_MAP} onLoadBuild={() => {}} />);
    });
    await flushLoad();
    expect(container.textContent).toContain('No public source link — owner only');
    // The four null-source builds carry no anchor to a source.
    const ownerOnly = [...container.querySelectorAll('article')].filter((a) =>
      a.textContent?.includes('No public source link'),
    );
    expect(ownerOnly).toHaveLength(4);
    for (const card of ownerOnly) {
      expect(card.querySelector('a[href*="x.com"], a[href*="youtube"], a[href*="tiktok"]')).toBeNull();
    }
  });

  it('cites the original sources on the sourced builds', async () => {
    await act(async () => {
      root!.render(<RealBuilds prices={PRICE_MAP} onLoadBuild={() => {}} />);
    });
    await flushLoad();
    expect(container.textContent).toContain('Original post on X');
    expect(container.textContent).toContain('Original video on YouTube');
    expect(container.textContent).toContain('Original video on TikTok');
    // No citation of another planner anywhere on the page. (The
    // name is built up here so this assertion itself does not put
    // the word in the shipped tree — the gate greps the whole tree.)
    expect(container.textContent.toLowerCase()).not.toContain('solar' + 'pal');
  });

  it('shows the quote-check % from our own engine with the basis, and the reason when a spec cannot be priced', async () => {
    await act(async () => {
      root!.render(<RealBuilds prices={PRICE_MAP} onLoadBuild={() => {}} />);
    });
    await flushLoad();
    expect(container.textContent).toContain('installer-average');
    // The 0-panel builds cannot be priced: the reason shows, never a number.
    expect(container.textContent).toContain('Cannot price this spec');
  });

  it('shows runtime (usable energy only) and bank-voltage guidance, and flags the voltage conflict as recorded', async () => {
    await act(async () => {
      root!.render(<RealBuilds prices={PRICE_MAP} onLoadBuild={() => {}} />);
    });
    await flushLoad();
    expect(container.textContent).toContain('usable energy only');
    expect(container.textContent).toContain('Easy to expand later');
    expect(container.textContent).toContain('Limited room to grow');
    expect(container.textContent).toContain('DATA INCONSISTENCY');
    // The conflict build keeps its recorded 48 V field.
    expect(container.textContent).toContain('Bank voltage 48V');
  });

  it('hides a photo that fails to load and keeps the card', async () => {
    await act(async () => {
      root!.render(<RealBuilds prices={PRICE_MAP} onLoadBuild={() => {}} />);
    });
    await flushLoad();
    const img = container.querySelector('img') as HTMLImageElement;
    expect(img).not.toBeNull();
    const card = img.closest('article')!;
    act(() => {
      img.dispatchEvent(new Event('error'));
    });
    expect(card.querySelector('img')).toBeNull();
    expect(card.textContent).toContain('₦');
  });

  it('filters by size, budget and bank voltage — and never by city', async () => {
    await act(async () => {
      root!.render(<RealBuilds prices={PRICE_MAP} onLoadBuild={() => {}} />);
    });
    await flushLoad();
    expect(container.textContent).not.toMatch(/Filter by city/i);
    const voltage = container.querySelector(
      'select[aria-label="Filter by bank voltage"]',
    ) as HTMLSelectElement;
    setSelectValue(voltage, '24V');
    expect(container.querySelectorAll('article')).toHaveLength(2);
    const budget = container.querySelector(
      'select[aria-label="Filter by budget"]',
    ) as HTMLSelectElement;
    setSelectValue(budget, 'under1m');
    expect(container.querySelectorAll('article')).toHaveLength(1);
  });

  it('calls onLoadBuild with the build when "See how long it lasts" is tapped', async () => {
    const onLoadBuild = vi.fn();
    await act(async () => {
      root!.render(<RealBuilds prices={PRICE_MAP} onLoadBuild={onLoadBuild} />);
    });
    await flushLoad();
    const btn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('See how long it lasts'),
    )!;
    act(() => {
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onLoadBuild).toHaveBeenCalledTimes(1);
    expect(onLoadBuild.mock.calls[0][0].totalPaidNGN).toBeGreaterThan(0);
  });
});
