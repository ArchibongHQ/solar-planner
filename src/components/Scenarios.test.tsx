// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import Scenarios, { type Scenario } from './Scenarios';
import type { PriceEntry, PriceMap } from '../engine/optimizer';
import { calcLoad, idleKwhPerDay, sizeNeed } from '../engine/sizing';
import { optimizeBuilds } from '../engine/optimizer';
import { DEFAULT_BRAND_SELECTION } from '../engine/brands';
import { APPLIANCES, stateInfo } from '../lib/planner';
import { naira } from '../lib/format';
import pricesData from '../data/prices.json';
import scenariosData from '../data/scenarios.json';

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

describe('Scenarios', () => {
  it('lazy-loads and renders all 19 personas', async () => {
    await act(async () => {
      root!.render(<Scenarios prices={PRICE_MAP} onApply={() => {}} />);
    });
    await flushLoad();
    expect(container.textContent).toContain('19 typical homes and businesses');
    const titles = [...container.querySelectorAll('article h3')].map((h) => h.textContent);
    expect(new Set(titles).size).toBe(19);
  });

  it('shows the stated budget as stated, next to our repriced total — never as our price', async () => {
    await act(async () => {
      root!.render(<Scenarios prices={PRICE_MAP} onApply={() => {}} />);
    });
    await flushLoad();
    expect(container.textContent).toContain('Stated budget:');
    expect(container.textContent).toContain('not our priced quote');
    expect(container.textContent).toContain('Our price for this load:');
    // No "about 1 yr" payback claim anywhere on the page (the
    // payback-vs-generator scenario title may use the word payback;
    // the claim is what is banned).
    expect(container.textContent).not.toContain('about 1 yr');
    expect(container.textContent).not.toMatch(/payback in|payback of/i);
  });

  it('carries the methodology note and the Kano sun hours from our states data', async () => {
    await act(async () => {
      root!.render(<Scenarios prices={PRICE_MAP} onApply={() => {}} />);
    });
    await flushLoad();
    expect(container.textContent).toContain('worst month of sun');
    expect(container.textContent).toContain('55 percent');
    // Kano: worst month December, 5.5 h; yearly 6.0 h — not 6.5 h.
    expect(container.textContent).toContain('December, 5.5 good sun hours a day; yearly average 6.0 h');
    expect(container.textContent).not.toContain('6.5');
  });

  it('has the 3 / 5 / 7.5 kVA envelope guides', async () => {
    await act(async () => {
      root!.render(<Scenarios prices={PRICE_MAP} onApply={() => {}} />);
    });
    await flushLoad();
    expect(container.textContent).toContain('What can X kVA power');
    expect(container.textContent).toContain('What a 3 kVA solar system can power');
    expect(container.textContent).toContain('What a 5 kVA solar system can power');
    expect(container.textContent).toContain('What a 7.5 kVA solar system can power');
  });

  it('carries the rainy-season note with the South-South worst-month figures', async () => {
    await act(async () => {
      root!.render(<Scenarios prices={PRICE_MAP} onApply={() => {}} />);
    });
    await flushLoad();
    expect(container.textContent).toContain('Why the planner sizes for the worst month');
    expect(container.textContent).toContain('Rivers gets 3.2 good sun hours a day in July');
    expect(container.textContent).toContain('Bayelsa gets 3.3 h in July');
  });

  it('flags the borehole pre-fill as the 1 HP surface pump, with no 0.5 HP entry invented', async () => {
    await act(async () => {
      root!.render(<Scenarios prices={PRICE_MAP} onApply={() => {}} />);
    });
    await flushLoad();
    expect(container.textContent).toContain('Pumping machine, 1 HP (surface)');
    expect(container.textContent).toContain('no 0.5 HP pump entry');
  });

  it('one click applies a scenario to the planner', async () => {
    const onApply = vi.fn();
    await act(async () => {
      root!.render(<Scenarios prices={PRICE_MAP} onApply={onApply} />);
    });
    await flushLoad();
    const btn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Use this scenario',
    )!;
    act(() => {
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0][0].id).toBe('what-3kva-can-power');
  });

  it('honours the scenario hours override on the hair-salon card (F2)', async () => {
    // The card's "Our price for this load" must be priced on the
    // scenario's own hours (dryer 3 h), not the catalogue hours
    // (dryer 0.25 h) — the two loads differ by ~3.3 kWh/day, so the
    // totals must differ and the card must show the override one.
    const salon = scenariosData.scenarios.find((s) => s.id === 'hair-salon-lagos')! as unknown as Scenario;
    const totalFor = (useOverride: boolean): number | null => {
      const selections = salon.appliances.flatMap((a) => {
        const lib = APPLIANCES.find((x) => x.id === a.id);
        if (!lib) return [];
        return [
          {
            id: lib.id,
            name: lib.name,
            watts: lib.watts,
            qty: a.qty,
            hoursPerDay:
              lib.kwhPerDay != null ? null : (useOverride ? (a.hours ?? lib.hours) : lib.hours),
            kwhPerDay: lib.kwhPerDay,
            surgeWatts: lib.surgeWatts,
            isAC: lib.isAC,
            isBigAC: lib.isBigAC,
            acKind: lib.acKind,
            dcOnly: lib.dcOnly,
            minTier: lib.minTier,
          },
        ];
      });
      const load = calcLoad(selections);
      if (load.dailyKwh <= 0) return null;
      const info = stateInfo(salon.state);
      const need = sizeNeed(
        load.dailyKwh,
        idleKwhPerDay(50),
        0.5,
        info.worst,
        undefined,
        load.nightKwh == null ? undefined : load.nightKwh + idleKwhPerDay(50) * 0.5,
      );
      const builds = optimizeBuilds(load, need, PRICE_MAP, undefined, {
        brands: { ...DEFAULT_BRAND_SELECTION },
      });
      return builds.find((b) => b.variant === 'balanced')?.totalCost ?? null;
    };
    const withOverride = totalFor(true);
    const catalogue = totalFor(false);
    expect(withOverride).not.toBeNull();
    expect(catalogue).not.toBeNull();
    expect(withOverride).not.toBe(catalogue);

    await act(async () => {
      root!.render(<Scenarios prices={PRICE_MAP} onApply={() => {}} />);
    });
    await flushLoad();
    const card = [...container.querySelectorAll('article')].find((a) =>
      a.textContent?.includes('hair salon'),
    )!;
    expect(card.textContent).toContain(`Our price for this load: ${naira(withOverride!)}`);
  });
});
