// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import Comparison from './Comparison';
import { calcLoad, idleKwhPerDay, sizeNeed, type ApplianceSelection } from '../engine/sizing';
import { optimizeBuilds, type CustomBuild } from '../engine/optimizer';
import appliancesData from '../data/appliances.json';
import pricesData from '../data/prices.json';
import systemsData from '../data/systems.json';
import type { SystemSpec } from '../engine/sizing';

// Silence React's "not configured to support act(...)" warning in vitest.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SYSTEMS = systemsData.systems as unknown as SystemSpec[];
const PRICE_MAP = Object.fromEntries(
  pricesData.prices.map((p) => [
    p.id,
    { id: p.id, name: p.name, plain: p.plain, price: p.price },
  ]),
);
const PRICE_NUMBERS: Record<string, number> = Object.fromEntries(
  pricesData.prices.map((p) => [p.id, p.price]),
);

/** the user's reference load: bulbs, fans, TV, decoder, laptop, phones, fridge. */
function referenceLoad(): ApplianceSelection[] {
  const byId = Object.fromEntries(appliancesData.appliances.map((a) => [a.id, a]));
  const pick = (id: string): ApplianceSelection => {
    const a = byId[id];
    return {
      id: a.id,
      name: a.name,
      watts: a.watts,
      qty: a.qty,
      hoursPerDay: a.hours,
      kwhPerDay: a.kwhPerDay,
      surgeWatts: a.surgeWatts,
      isAC: a.isAC,
      isBigAC: a.isBigAC,
      minTier: a.minTier,
    };
  };
  return ['bulb', 'fan', 'tv', 'dec', 'lap', 'phone', 'fridge'].map(pick);
}

function referenceBuilds(): CustomBuild[] {
  const load = calcLoad(referenceLoad());
  const need = sizeNeed(load.dailyKwh, idleKwhPerDay(50), 0.5, 4.1);
  return optimizeBuilds(load, need, PRICE_MAP);
}

describe('Comparison missing totals and dedup (findings A3, A8)', () => {
  let root: Root | null = null;
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    container.remove();
    document.body.innerHTML = '';
  });

  async function renderWith(props: {
    builds: CustomBuild[];
    equipmentTotals: Record<string, number>;
    installedTotals: Record<string, number>;
  }) {
    const load = calcLoad(referenceLoad());
    root = createRoot(container);
    await act(async () => {
      root?.render(
        <Comparison
          load={load}
          systems={SYSTEMS}
          sunHours={4.1}
          nightShare={0.5}
          builds={props.builds}
          equipmentTotals={props.equipmentTotals}
          installedTotals={props.installedTotals}
          prices={PRICE_NUMBERS}
          bosChoices={{}}
          onBosChange={() => {}}
          onOpenSystem={() => {}}
        />,
      );
    });
  }

  it('shows —, never ₦0, when a system total is missing (finding A3)', async () => {
    await renderWith({
      builds: referenceBuilds(),
      equipmentTotals: {},
      installedTotals: {},
    });
    const cells = Array.from(container.querySelectorAll('td'));
    expect(cells.some((td) => td.textContent === '—')).toBe(true);
    expect(container.textContent).not.toContain('₦0');
  });

  it('keeps builds that differ in autonomy on separate cards (finding A8)', async () => {
    const builds = referenceBuilds();
    const balanced = builds.find((b) => b.variant === 'balanced')!;
    // Same panels, battery, inverter and cost as Balanced — but a
    // second night of battery cover. The old key collapsed these.
    const extra: CustomBuild = { ...balanced, autonomyDays: 2 };
    await renderWith({
      builds: [...builds, extra],
      equipmentTotals: {},
      installedTotals: {},
    });
    const cards = container.querySelectorAll('article');
    // Lean + Balanced still merge (identical full spec); Comfort and
    // the two-night Balanced are their own cards.
    expect(cards.length).toBe(3);
    expect(container.textContent).toContain('2 nights of battery cover');
  });

  it('merges the notes of builds that truly snap together (finding A8)', async () => {
    const builds = referenceBuilds();
    const balanced = builds.find((b) => b.variant === 'balanced')!;
    const twin: CustomBuild = {
      ...balanced,
      notes: ['A note only this variant carries.'],
    };
    await renderWith({
      builds: [...builds, twin],
      equipmentTotals: {},
      installedTotals: {},
    });
    // Still two cards (Lean + Balanced merged, Comfort) — and the
    // merged card carries both variants' notes.
    expect(container.querySelectorAll('article').length).toBe(2);
    expect(container.textContent).toContain('A note only this variant carries.');
  });
});
