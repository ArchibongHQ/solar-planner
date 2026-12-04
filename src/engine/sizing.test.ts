import { describe, expect, it } from 'vitest';
import {
  calcLoad,
  DEFAULT_RULES,
  equipmentCost,
  gridCost,
  idleKwhPerDay,
  inverterNeedKw,
  peakForSystem,
  roundUp1,
  sizeNeed,
  smallestFitting,
  systemFits,
  whyNotSmaller,
  type ApplianceSelection,
  type SystemSpec,
} from './sizing';
import appliancesData from '../data/appliances.json';
import systemsData from '../data/systems.json';
import pricesData from '../data/prices.json';

const systems = systemsData.systems as unknown as SystemSpec[];
const priceMap: Record<string, number> = Object.fromEntries(
  pricesData.prices.map((p) => [p.id, p.price]),
);

/** The approved reference load: 8 bulbs, 3 fans, TV, decoder+router,
 *  laptop, 3 phones, fridge — FCT Abuja, Band A, even day/night. */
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

describe('reference load (plan §1, verified numbers)', () => {
  const load = calcLoad(referenceLoad());

  it('uses 5.38 kWh a day', () => {
    expect(load.dailyKwh).toBeCloseTo(5.38, 2);
  });

  it('peaks at 660 W and surges to 1,110 W', () => {
    expect(load.peakW).toBe(660);
    expect(load.surgeW).toBe(1110);
    expect(load.extraSurgeW).toBe(450);
  });

  it('needs 4.11 kWh of battery, 2.17 kWp of panels, 0.83 kW of inverter', () => {
    const need = sizeNeed(load.dailyKwh, idleKwhPerDay(50), 0.5, 4.1);
    expect(need.totalKwh).toBeCloseTo(6.58, 2);
    expect(need.nightKwh).toBeCloseTo(3.29, 2);
    expect(need.batteryKwh).toBeCloseTo(4.11, 2);
    expect(need.pvKwp).toBeCloseTo(2.17, 2);
    // 660 W / 0.80 = 825 W — shown rounded to two decimals as 0.83 kW.
    expect(inverterNeedKw(load.peakW)).toBeCloseTo(0.825, 3);
    expect(Math.round(inverterNeedKw(load.peakW) * 100) / 100).toBe(0.83);
  });

  it('costs about ₦33,813 a month on the grid at ₦209.50', () => {
    const grid = gridCost(load.dailyKwh, 209.5);
    expect(grid.monthlyKwh).toBeCloseTo(161.4, 1);
    expect(grid.monthlyCost).toBeCloseTo(33813, 0);
    expect(grid.annualCost).toBeCloseTo(405760, 0);
  });

  it('fits Medium small as the smallest named system', () => {
    const idx = smallestFitting(load, systems, 4.1, 0.5);
    expect(idx).toBe(2);
    expect(systems[idx].name).toBe('Medium small');
  });

  it('fails Small on battery, with a clear reason', () => {
    const small = systems[1];
    expect(systemFits(load, small, 4.1, 0.5).fits).toBe(false);
    expect(whyNotSmaller(load, small, 4.1, 0.5, systems)).toMatch(/battery/i);
  });

  it('prices Medium small at ~₦2.60m and Medium at ~₦4.30m', () => {
    // Totals fell with the 4 Dec 2026 price refresh and the
    // marketplace protection prices: Medium small's itemised BoS is
    // ₦131,695.56 (was ₦196,548.65 under the old 63 A / E-Box
    // defaults) and Medium's is ₦293,695.56 with a priced combiner.
    expect(equipmentCost(systems[2], priceMap).total).toBe(2600000);
    expect(equipmentCost(systems[3], priceMap).total).toBe(4300000);
    expect(equipmentCost(systems[0], priceMap).total).toBe(690000);
  });
});

describe('load maths', () => {
  it('returns zero for an empty load', () => {
    const load = calcLoad([]);
    expect(load.dailyKwh).toBe(0);
    expect(load.peakW).toBe(0);
    expect(load.surgeW).toBe(0);
  });

  it('uses fixed kWh/day for fridges and freezers', () => {
    const load = calcLoad([
      { id: 'fridge', watts: 150, qty: 2, hoursPerDay: null, kwhPerDay: 1.2, surgeWatts: 600 },
    ]);
    expect(load.dailyKwh).toBeCloseTo(2.4, 2);
    expect(load.peakW).toBe(300);
    expect(load.surgeW).toBe(750);
  });

  it('counts only the largest N air conditioners for a system', () => {
    const load = calcLoad([
      { id: 'bulb', watts: 10, qty: 4, hoursPerDay: 6, kwhPerDay: null, surgeWatts: 0 },
      { id: 'ac15', watts: 1100, qty: 2, hoursPerDay: 6, kwhPerDay: null, surgeWatts: 3300, isAC: true },
    ]);
    expect(load.peakW).toBe(2240);
    expect(load.acCount).toBe(2);
    expect(peakForSystem(load, 1)).toBe(1140);
    expect(peakForSystem(load, 2)).toBe(2240);
  });

  it('rejects a load no named system can carry', () => {
    const load = calcLoad([
      { id: 'ac2', watts: 1500, qty: 3, hoursPerDay: 6, kwhPerDay: null, surgeWatts: 4500, isAC: true, isBigAC: true, minTier: 5 },
      { id: 'heater', watts: 2000, qty: 2, hoursPerDay: 1.5, kwhPerDay: null, surgeWatts: 0, minTier: 3 },
      { id: 'oven', watts: 2500, qty: 1, hoursPerDay: 0.5, kwhPerDay: null, surgeWatts: 0, minTier: 3 },
    ]);
    expect(smallestFitting(load, systems, 4.1, 0.5)).toBe(-1);
  });

  it('respects minimum tiers for heavy items', () => {
    const load = calcLoad([
      { id: 'cooker', watts: 2000, qty: 1, hoursPerDay: 1, kwhPerDay: null, surgeWatts: 0, minTier: 3 },
    ]);
    // Even though the energy is small, the cooker forces Medium or bigger.
    expect(smallestFitting(load, systems, 4.1, 0.5)).toBeGreaterThanOrEqual(3);
  });

  it('rounds needs up, never down', () => {
    expect(roundUp1(4.11)).toBe(4.2);
    expect(roundUp1(2.17)).toBe(2.2);
    expect(roundUp1(4.1)).toBe(4.1);
  });

  it('sizes more PV where the sun is weaker', () => {
    const lagos = sizeNeed(5.38, idleKwhPerDay(50), 0.5, 3.8);
    const kano = sizeNeed(5.38, idleKwhPerDay(50), 0.5, 5.5);
    expect(lagos.pvKwp).toBeGreaterThan(kano.pvKwp);
    expect(lagos.batteryKwh).toBeCloseTo(kano.batteryKwh, 6);
  });

  it('needs more battery at night than in the day', () => {
    const day = sizeNeed(5.38, idleKwhPerDay(50), 0.3, 4.1);
    const night = sizeNeed(5.38, idleKwhPerDay(50), 0.7, 4.1);
    expect(night.batteryKwh).toBeGreaterThan(day.batteryKwh);
  });

  it('uses the default rules from the plan', () => {
    expect(DEFAULT_RULES).toEqual({
      invLoad: 0.8,
      batUse: 0.8,
      batLoss: 0.03,
      pvLoss: 0.75,
      ownSurge: 3,
      daysPerMonth: 30,
    });
  });

  it('throws on an unknown priceId instead of pricing it at ₦0 (finding 6b)', () => {
    const bad = { ...systems[2], parts: [{ priceId: 'no-such-part', qty: 1 }] };
    expect(() => equipmentCost(bad, priceMap)).toThrow(/Unknown priceId/);
  });
});
