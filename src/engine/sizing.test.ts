import { describe, expect, it } from 'vitest';
import {
  bankVoltageGuidance,
  calcLoad,
  DC_ONLY_MESSAGE,
  DEFAULT_RULES,
  dutyFactorFor,
  equipmentCost,
  gridCost,
  idleKwhPerDay,
  inverterNeedKw,
  lineKwh,
  needForSystem,
  peakForSystem,
  roundUp1,
  sizeNeed,
  smallestFitting,
  SURGE_MODEL_LIMIT,
  systemFits,
  usableKwh,
  whyNotSmaller,
  type ApplianceSelection,
  type SystemSpec,
} from './sizing';
import appliancesData from '../data/appliances.json';
import scenariosData from '../data/scenarios.json';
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

  it('prices Medium small at ~₦2.60m and Medium at ~₦4.04m', () => {
    // Totals fell with the 4 Dec 2026 price refresh and the
    // marketplace protection prices: Medium small's itemised BoS is
    // ₦131,695.56 (was ₦196,548.65 under the old 63 A / E-Box
    // defaults) and Medium's is ₦293,695.56 with a priced combiner.
    // Medium fell again on 7 Dec 2026: the Deriy 14.3 kWh pack
    // (₦1,978,200, checked that day) replaced the SRNE 10.24 kWh
    // pack (₦2,247,191.02), restoring the reference 14.3 kWh
    // battery — equipment ₦4,300,000 → ₦4,040,000.
    expect(equipmentCost(systems[2], priceMap).total).toBe(2600000);
    expect(equipmentCost(systems[3], priceMap).total).toBe(4040000);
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

describe('duty factor (E1) — energy only, keyed off acKind', () => {
  const ac15: ApplianceSelection = {
    id: 'ac15',
    watts: 1100,
    qty: 1,
    hoursPerDay: 6,
    kwhPerDay: null,
    surgeWatts: 2500,
    isAC: true,
    acKind: 'inverter',
  };
  const ac15nv: ApplianceSelection = {
    id: 'ac15nv',
    watts: 1200,
    qty: 1,
    hoursPerDay: 6,
    kwhPerDay: null,
    surgeWatts: 4000,
    isAC: true,
    acKind: 'non-inverter',
  };

  it('counts an inverter AC at 0.55 over the counted hours: 1,100 W x 0.55 x 6 h = 3.63 kWh/day', () => {
    // Before the factor this line was 6.6 kWh/day; after, 3.63.
    expect(dutyFactorFor(ac15)).toBe(0.55);
    expect(lineKwh(ac15)).toBeCloseTo(3.63, 10);
    expect(calcLoad([ac15]).dailyKwh).toBeCloseTo(3.63, 10);
  });

  it('leaves the user\'s reference load unchanged — it has no AC', () => {
    expect(calcLoad(referenceLoad()).dailyKwh).toBeCloseTo(5.38, 2);
  });

  it('counts a non-inverter AC at 0.80: 1,200 W x 0.80 x 6 h = 5.76 kWh/day', () => {
    // Before the factor this line was 7.2 kWh/day; after, 5.76.
    expect(dutyFactorFor(ac15nv)).toBe(0.8);
    expect(lineKwh(ac15nv)).toBeCloseTo(5.76, 10);
  });

  it('still sizes peak and surge on FULL running watts', () => {
    const load = calcLoad([ac15]);
    expect(load.peakW).toBe(1100);
    expect(load.extraSurgeW).toBe(1400);
    expect(load.surgeW).toBe(2500);
  });

  it('leaves the counted hours unchanged (6 h stays 6 h)', () => {
    expect(ac15.hoursPerDay).toBe(6);
    expect(lineKwh({ ...ac15, hoursPerDay: 3 })).toBeCloseTo(1.815, 10);
  });

  it('totals the fridge + 1 HP AC Lagos scenario at ~7.7 kWh/day', () => {
    // The fridge-ac-tv-lagos persona pre-fill, duty-adjusted:
    // ac1 900 W x 0.55 x 6 h = 2.97 + fridge 1.2 + TV 0.48 +
    // decoder 0.36 + bulbs 0.48 + fans 2.25 = 7.74 kWh/day.
    const byId = Object.fromEntries(appliancesData.appliances.map((a) => [a.id, a]));
    const scenario = (
      scenariosData.scenarios as { id: string; appliances: { id: string; qty: number; hours?: number }[] }[]
    ).find((s) => s.id === 'fridge-ac-tv-lagos')!;
    const items: ApplianceSelection[] = scenario.appliances.map((sel) => {
      const a = byId[sel.id];
      return {
        id: a.id,
        name: a.name,
        watts: a.watts,
        qty: sel.qty,
        hoursPerDay: a.kwhPerDay != null ? null : (sel.hours ?? a.hours),
        kwhPerDay: a.kwhPerDay,
        surgeWatts: a.surgeWatts,
        isAC: a.isAC,
        isBigAC: a.isBigAC,
        acKind: (a as { acKind?: 'inverter' | 'non-inverter' }).acKind,
        minTier: a.minTier,
      };
    });
    expect(calcLoad(items).dailyKwh).toBeCloseTo(7.74, 2);
  });

  it('applies no factor when acKind is absent (hand-built selections predate the field)', () => {
    const bare: ApplianceSelection = {
      id: 'ac15',
      watts: 1100,
      qty: 1,
      hoursPerDay: 6,
      kwhPerDay: null,
      surgeWatts: 2500,
      isAC: true,
    };
    expect(dutyFactorFor(bare)).toBe(1);
    expect(lineKwh(bare)).toBeCloseTo(6.6, 10);
  });
});

describe('usable energy — one shared helper (E3)', () => {
  it('usableKwh uses 0.8 for lithium and 0.5 for tubular', () => {
    expect(usableKwh(5.12, 'lithium')).toBeCloseTo(4.096, 10);
    expect(usableKwh(5.12, 'tubular')).toBeCloseTo(2.56, 10);
    expect(usableKwh(11.5, 'tubular')).toBeCloseTo(5.75, 10);
    expect(usableKwh(5.12)).toBeCloseTo(4.096, 10);
  });

  it('a tubular build needs more nameplate kWh for the same night energy', () => {
    const lithium = sizeNeed(5.38, idleKwhPerDay(50), 0.5, 4.1);
    const tubular = sizeNeed(5.38, idleKwhPerDay(50), 0.5, 4.1, DEFAULT_RULES, undefined, 'tubular');
    expect(lithium.batteryKwh).toBeCloseTo(4.11, 2);
    expect(tubular.batteryKwh).toBeCloseTo(6.58, 2);
    expect(tubular.batteryKwh).toBeGreaterThan(lithium.batteryKwh);
    // Same night energy, same PV: only the battery need moves.
    expect(tubular.nightKwh).toBeCloseTo(lithium.nightKwh, 10);
    expect(tubular.pvKwp).toBeCloseTo(lithium.pvKwp, 10);
  });
});

describe('bank-voltage guidance (C6)', () => {
  it('48 V is easy to expand later', () => {
    const g = bankVoltageGuidance(48)!;
    expect(g.headline).toBe('Easy to expand later');
    expect(g.documentedException).toBe(false);
  });

  it('24 V has limited room to grow', () => {
    const g = bankVoltageGuidance(24)!;
    expect(g.headline).toBe('Limited room to grow');
    expect(g.documentedException).toBe(false);
  });

  it('names the Medium-small 24 V exception only when the caller flags it', () => {
    const plain = bankVoltageGuidance(24)!;
    expect(plain.note).not.toMatch(/Documented exception/);
    const flagged = bankVoltageGuidance(24, { documentedException: true })!;
    expect(flagged.headline).toBe('Limited room to grow');
    expect(flagged.documentedException).toBe(true);
    expect(flagged.note).toMatch(/Documented exception: no 48 V 3.3 kW hybrid was stocked/);
  });

  it('returns null for a plug-in kit (no bank voltage)', () => {
    expect(bankVoltageGuidance(null)).toBeNull();
  });
});

describe('DC-only loads (E4) and the surge-model limit (C7)', () => {
  const dcPump: ApplianceSelection = {
    id: 'dc-pump-1hp',
    watts: 750,
    qty: 1,
    hoursPerDay: 1,
    kwhPerDay: null,
    surgeWatts: 750,
    dcOnly: true,
  };

  it('flags a DC-pump-only load and needs no battery against a named system', () => {
    const load = calcLoad([dcPump]);
    expect(load.dcOnly).toBe(true);
    expect(load.dailyKwh).toBeCloseTo(0.75, 10);
    const tiny = systems[0];
    expect(needForSystem(load, tiny, 4.1, 0.5).batteryKwh).toBe(0);
  });

  it('a mixed DC + AC load is not DC-only', () => {
    const fridge: ApplianceSelection = {
      id: 'fridge',
      watts: 150,
      qty: 1,
      hoursPerDay: null,
      kwhPerDay: 1.2,
      surgeWatts: 600,
    };
    expect(calcLoad([dcPump, fridge]).dcOnly).toBe(false);
  });

  it('exports the DC-only verdict copy verbatim', () => {
    expect(DC_ONLY_MESSAGE).toBe(
      'no inverter needed — DC pump runs straight from panels in the daytime',
    );
  });

  it('exports the surge-model limitation for the How-it-works page', () => {
    expect(SURGE_MODEL_LIMIT).toMatch(/5,600 W/);
    expect(SURGE_MODEL_LIMIT).toMatch(/simultaneous restart|restarting at the same instant/);
  });
});
