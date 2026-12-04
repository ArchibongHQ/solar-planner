import { describe, expect, it } from 'vitest';
import { moneyProjection, optimizeBuilds, type PriceMap } from './optimizer';
import { calcLoad, idleKwhPerDay, sizeNeed, type ApplianceSelection } from './sizing';
import appliancesData from '../data/appliances.json';
import pricesData from '../data/prices.json';

const priceMap: PriceMap = Object.fromEntries(
  pricesData.prices.map((p) => [
    p.id,
    { id: p.id, name: p.name, plain: p.plain, price: p.price },
  ]),
);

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

describe('optimizer — reference load', () => {
  const load = calcLoad(referenceLoad());
  const need = sizeNeed(load.dailyKwh, idleKwhPerDay(50), 0.5, 4.1);
  const builds = optimizeBuilds(load, need, priceMap);

  it('returns Lean, Balanced and Comfort', () => {
    expect(builds.map((b) => b.variant)).toEqual(['lean', 'balanced', 'comfort']);
  });

  it('covers the need on every variant', () => {
    for (const b of builds) {
      expect(b.batteryKwh).toBeGreaterThanOrEqual(need.batteryKwh);
      expect(b.pvKwp).toBeGreaterThanOrEqual(need.pvKwp);
      expect(b.inverterKw).toBeGreaterThanOrEqual(load.peakW / 1000 / 0.8);
    }
  });

  it('costs never fall from Lean to Comfort', () => {
    // Lean and Balanced snap to the same parts for this load (4 panels,
    // one 5 kWh battery) — the 15% headroom fits inside the same whole
    // units. Comfort is strictly dearer: two nights of battery.
    expect(builds[0].totalCost).toBeLessThanOrEqual(builds[1].totalCost);
    expect(builds[1].totalCost).toBeLessThan(builds[2].totalCost);
  });

  it('lands the Balanced build between the two named tiers', () => {
    // Cheaper than Medium (~₦5.38m equipment) and in the gap the fixed
    // tiers cannot reach; dearer than Medium small's equipment cost
    // because install, delivery and VAT are included.
    expect(builds[1].totalCost).toBeGreaterThan(2500000);
    expect(builds[1].totalCost).toBeLessThan(4000000);
  });

  it('gives Comfort two nights of battery', () => {
    expect(builds[2].autonomyDays).toBe(2);
    expect(builds[2].batteryKwh).toBeGreaterThan(builds[1].batteryKwh);
  });

  it('sizes 4 panels for Lean and Balanced, 5 for Comfort', () => {
    expect(builds[0].panels).toBe(4);
    expect(builds[1].panels).toBe(4);
    expect(builds[2].panels).toBe(5);
  });

  it('returns nothing for an empty load', () => {
    const empty = calcLoad([]);
    const emptyNeed = sizeNeed(0, idleKwhPerDay(50), 0.5, 4.1);
    expect(optimizeBuilds(empty, emptyNeed, priceMap)).toEqual([]);
  });
});

describe('optimizer — out of scope (finding 4)', () => {
  /** A load needing more than 16 kW of inverter. */
  function hugeLoad(): ApplianceSelection[] {
    return [
      {
        id: 'heater-farm',
        name: 'Heaters',
        watts: 20000,
        qty: 1,
        hoursPerDay: 2,
        kwhPerDay: null,
        surgeWatts: 0,
      },
    ];
  }

  it('returns no right-sized builds past 16 kW of inverter need', () => {
    const load = calcLoad(hugeLoad());
    expect(load.peakW / 1000 / 0.8).toBeGreaterThan(16);
    const need = sizeNeed(load.dailyKwh, idleKwhPerDay(50), 0.5, 4.1);
    expect(optimizeBuilds(load, need, priceMap)).toEqual([]);
  });

  it('still builds at exactly 16 kW of inverter need', () => {
    const load = calcLoad([
      {
        id: 'edge',
        name: 'Edge load',
        watts: 12800,
        qty: 1,
        hoursPerDay: 1,
        kwhPerDay: null,
        surgeWatts: 0,
      },
    ]);
    expect(load.peakW / 1000 / 0.8).toBeCloseTo(16, 6);
    const need = sizeNeed(load.dailyKwh, idleKwhPerDay(50), 0.5, 4.1);
    expect(optimizeBuilds(load, need, priceMap)).toHaveLength(3);
  });
});

describe('money projection', () => {
  it('pays back in roughly 8 years for the reference load', () => {
    const m = moneyProjection(5.38, 209.5, 3090000, 1250000);
    expect(m.gridMonthly).toBeCloseTo(33813, 0);
    expect(m.gridAnnual).toBeCloseTo(405760, 0);
    expect(m.paybackYears).not.toBeNull();
    expect(m.paybackYears as number).toBeGreaterThan(7);
    expect(m.paybackYears as number).toBeLessThan(9);
  });

  it('saves money over 10 years once tariffs rise', () => {
    const m = moneyProjection(5.38, 209.5, 3090000, 1250000);
    expect(m.tenYearSaving).toBeGreaterThan(0);
    expect(m.tenYearGridCost).toBeGreaterThan(m.tenYearSolarCost);
  });

  it('marks the battery replacement in year 9', () => {
    const m = moneyProjection(5.38, 209.5, 3090000, 1250000);
    expect(m.batteryReplacementYear).toBe(9);
    expect(m.batteryReplacementCost).toBe(1250000);
    expect(m.yearly).toHaveLength(10);
    expect(m.yearly[8].solarCost).toBeGreaterThan(m.yearly[7].solarCost);
  });

  it('has no payback when there is no grid bill to save', () => {
    const m = moneyProjection(5.38, 0, 3090000, 1250000);
    expect(m.paybackYears).toBeNull();
  });
});
