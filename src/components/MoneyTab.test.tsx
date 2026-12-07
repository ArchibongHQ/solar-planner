// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import MoneyTab from './MoneyTab';
import { calcLoad, idleKwhPerDay, sizeNeed } from '../engine/sizing';
import { moneyProjection, optimizeBuilds, type PriceEntry, type PriceMap } from '../engine/optimizer';
import { DEFAULT_BRAND_SELECTION } from '../engine/brands';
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

describe('MoneyTab — DC-only build', () => {
  it('shows panels + controller + install with no inverter line', () => {
    const load = calcLoad([
      {
        id: 'dc-pump-1hp',
        name: 'DC solar pump, 1 HP (borehole)',
        watts: 750,
        qty: 1,
        hoursPerDay: 1,
        kwhPerDay: null,
        surgeWatts: 750,
        isAC: false,
        isBigAC: false,
        dcOnly: true,
        minTier: 0,
      },
    ]);
    expect(load.dcOnly).toBe(true);
    const need = sizeNeed(load.dailyKwh, idleKwhPerDay(50), 0.5, 4.1);
    const builds = optimizeBuilds(load, need, PRICE_MAP, undefined, {
      brands: { ...DEFAULT_BRAND_SELECTION },
    });
    const balanced = builds.find((b) => b.variant === 'balanced')!;
    expect(balanced.parts.some((p) => p.name.toLowerCase().includes('inverter'))).toBe(false);
    act(() => {
      root!.render(
        <MoneyTab
          load={load}
          price={209.5}
          money={null}
          nightShare={0.5}
          installedTotal={null}
          systemName={null}
          dcBuild={balanced}
          isDcOnly
        />,
      );
    });
    const text = container.textContent ?? '';
    expect(text).toContain('A DC-only build — no inverter');
    expect(text).toContain('no inverter needed');
    expect(text).toContain('Installation');
    expect(text).toContain('Total');
    // No inverter line anywhere on the tab.
    expect(text).not.toMatch(/inverter —|inverter:/i);
    expect(text).not.toContain('kW inverter');
  });

  it('shows the median-build benchmark and the generator model on a normal load', () => {
    const load = calcLoad([
      {
        id: 'fridge',
        name: 'Fridge',
        watts: 150,
        qty: 1,
        hoursPerDay: null,
        kwhPerDay: 1.2,
        surgeWatts: 0,
        isAC: false,
        isBigAC: false,
        minTier: 0,
      },
    ]);
    const money = moneyProjection(load.dailyKwh, 209.5, 2600000, 900000);
    act(() => {
      root!.render(
        <MoneyTab
          load={load}
          price={209.5}
          money={money}
          nightShare={0.5}
          installedTotal={2600000}
          systemName="Medium small"
          medianBuildNGN={2200000}
        />,
      );
    });
    const text = container.textContent ?? '';
    expect(text).toContain('The typical real build costs');
    expect(text).toContain('₦2,200,000');
    expect(text).toContain('What a generator costs instead');
    expect(text).toContain('Petrol (litres a day)');
    expect(text).toContain('a year');
    // A fridge-only load on a ₦2.6m system pays back in ~30 years —
    // longer than the panels' 25-year life — so the verdict is
    // "Don't buy yet" (C3).
    expect(text).toContain("Don't buy yet");
    expect(text).toContain('30.2 years');
    // Fuel band (C1): defaults 4 L/day × ₦1,000/L + ₦60,000/yr.
    // 10 years at −30% fuel: ₦10,820,000; at +30%: ₦19,580,000.
    expect(text).toContain('₦10,820,000');
    expect(text).toContain('₦19,580,000');
  });

  it('shows no don\'t-buy-yet verdict when payback is inside the panel life', () => {
    const load = calcLoad([
      { id: 'fridge', name: 'Fridge', watts: 150, qty: 1, hoursPerDay: null, kwhPerDay: 1.2, surgeWatts: 0, isAC: false, isBigAC: false, minTier: 0 },
      { id: 'fan', name: 'Ceiling fan', watts: 75, qty: 3, hoursPerDay: 10, kwhPerDay: null, surgeWatts: 0, isAC: false, isBigAC: false, minTier: 0 },
      { id: 'laptop', name: 'Laptop', watts: 65, qty: 1, hoursPerDay: 8, kwhPerDay: null, surgeWatts: 0, isAC: false, isBigAC: false, minTier: 0 },
      { id: 'tv', name: 'TV, 43 inch', watts: 80, qty: 1, hoursPerDay: 6, kwhPerDay: null, surgeWatts: 0, isAC: false, isBigAC: false, minTier: 0 },
      { id: 'led', name: 'LED bulbs', watts: 10, qty: 8, hoursPerDay: 6, kwhPerDay: null, surgeWatts: 0, isAC: false, isBigAC: false, minTier: 0 },
      { id: 'decoder', name: 'Decoder and router', watts: 30, qty: 1, hoursPerDay: 12, kwhPerDay: null, surgeWatts: 0, isAC: false, isBigAC: false, minTier: 0 },
    ]);
    const money = moneyProjection(load.dailyKwh, 209.5, 3040000, 900000);
    expect(money.paybackYears).not.toBeNull();
    expect(money.paybackYears!).toBeLessThan(25);
    act(() => {
      root!.render(
        <MoneyTab
          load={load}
          price={209.5}
          money={money}
          nightShare={0.5}
          installedTotal={3040000}
          systemName="Medium small"
        />,
      );
    });
    expect(container.textContent).not.toContain("Don't buy yet");
  });

  it('says don\'t buy yet when solar never pays for itself (payback null)', () => {
    const load = calcLoad([
      { id: 'fridge', name: 'Fridge', watts: 150, qty: 1, hoursPerDay: null, kwhPerDay: 1.2, surgeWatts: 0, isAC: false, isBigAC: false, minTier: 0 },
    ]);
    const money = moneyProjection(load.dailyKwh, 0, 2600000, 900000);
    expect(money.paybackYears).toBeNull();
    act(() => {
      root!.render(
        <MoneyTab
          load={load}
          price={0}
          money={money}
          nightShare={0.5}
          installedTotal={2600000}
          systemName="Medium small"
        />,
      );
    });
    const text = container.textContent ?? '';
    expect(text).toContain("Don't buy yet");
    expect(text).toContain('never pays for itself');
  });
});
