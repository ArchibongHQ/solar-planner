import { describe, expect, it } from 'vitest';
import {
  batteryLifeYearsForClass,
  installCostForKva,
  installedCost,
  moneyProjection,
  optimizeBuilds,
  type PriceMap,
} from './optimizer';
import {
  calcLoad,
  DC_ONLY_MESSAGE,
  idleKwhPerDay,
  sizeNeed,
  type ApplianceSelection,
  type SystemSpec,
} from './sizing';
import appliancesData from '../data/appliances.json';
import pricesData from '../data/prices.json';
import systemsData from '../data/systems.json';

const systems = systemsData.systems as unknown as SystemSpec[];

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
    // Cheaper than Medium (~₦4.69m installed, Deriy 14.3 kWh battery
    // since the 7 Dec 2026 restore) and in the gap the fixed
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

describe('install tier lookup (P10 wiring — closes the Phase 1A transient)', () => {
  it('charges the small tier up to 3.5 kVA, large to 7.5 kVA, XL above', () => {
    expect(installCostForKva(0, priceMap)).toBe(200000);
    expect(installCostForKva(3, priceMap)).toBe(200000);
    expect(installCostForKva(3.5, priceMap)).toBe(200000);
    expect(installCostForKva(4.2, priceMap)).toBe(300000);
    expect(installCostForKva(6, priceMap)).toBe(300000);
    expect(installCostForKva(7.5, priceMap)).toBe(300000);
    expect(installCostForKva(12, priceMap)).toBe(400000);
  });

  it('fails loudly when a tier price is missing — no fallback to the superseded figure', () => {
    const { 'install-large': _dropped, ...rest } = priceMap;
    expect(() => installCostForKva(6, rest)).toThrow(/install-large/);
  });

  it('prices the reference-load Balanced build at ₦2,970,000 on the recommended defaults (F1)', () => {
    // One default (F1): the no-arg build uses the recommended
    // defaults — 4x Jinko 650 W ₦627,200 + Deye 6 kW ₦520,800 +
    // 1x Pylontech UF5000 5.12 kWh ₦1,098,900 (parts ₦2,246,900);
    // BoS ₦189,988; tiered install ₦300,000 (6 kVA); delivery
    // ₦50,000; VAT ₦182,767.
    const load = calcLoad(referenceLoad());
    const need = sizeNeed(load.dailyKwh, idleKwhPerDay(50), 0.5, 4.1);
    const builds = optimizeBuilds(load, need, priceMap);
    expect(builds[1].variant).toBe('balanced');
    expect(builds[1].installCost).toBe(300000);
    expect(builds[1].partsCost).toBe(2246900);
    expect(builds[1].totalCost).toBe(2970000);
    expect(builds[1].inverterName).toMatch(/Deye 6 kW/);
    expect(builds[1].parts.some((p) => p.priceId === 'pylontech-uf5000')).toBe(true);
    expect(builds[1].parts.some((p) => p.priceId === 'jinko-650')).toBe(true);
    // The no-arg build IS the app-default build: an explicit empty
    // selection must price identically — two totals for one load
    // was the F1 defect.
    const explicit = optimizeBuilds(load, need, priceMap, undefined, { brands: {} });
    expect(explicit[1].totalCost).toBe(builds[1].totalCost);
    expect(explicit[1].partsCost).toBe(builds[1].partsCost);
  });

  it('applies the tier in installedCost for named systems too', () => {
    const msmall = systems.find((s) => s.id === 'msmall')!;
    const medium = systems.find((s) => s.id === 'medium')!;
    const large = systems.find((s) => s.id === 'large')!;
    expect(installedCost(msmall, priceMap).install).toBe(200000);
    expect(installedCost(medium, priceMap).install).toBe(300000);
    expect(installedCost(large, priceMap).install).toBe(400000);
    const tiny = systems.find((s) => s.id === 'tiny')!;
    expect(installedCost(tiny, priceMap).install).toBe(0);
  });
});

describe('brand-parameterized builds (E2)', () => {
  function refBuilds(options: Parameters<typeof optimizeBuilds>[4] = {}) {
    const load = calcLoad(referenceLoad());
    const need = sizeNeed(load.dailyKwh, idleKwhPerDay(50), 0.5, 4.1);
    return optimizeBuilds(load, need, priceMap, undefined, options);
  }

  it('uses the recommended defaults (Deye / Pylontech / Jinko) when a selection is supplied', () => {
    const builds = refBuilds({ brands: {} });
    expect(builds[1].inverterName).toMatch(/Deye 6 kW/);
    expect(builds[1].parts.some((p) => p.priceId === 'pylontech-uf5000')).toBe(true);
    expect(builds[1].parts.some((p) => p.priceId === 'jinko-650')).toBe(true);
    // The explicit empty selection is the same build as the no-arg
    // default (F1): both price the recommended brands.
    expect(builds[1].totalCost).toBe(2970000);
    // Every main part is priced (unpricedParts is empty), but the
    // build still excludes unpriced items: its protection lines
    // carry 8 unpriced lines, as the no-arg build does too.
    expect(builds[1].unpricedParts).toEqual([]);
    expect(builds[1].unpricedBosCount).toBe(8);
    expect(builds[1].excludesUnpriced).toBe(true);
  });

  it('reprices the total when the battery brand changes', () => {
    const pylontech = refBuilds({ brands: { battery: 'pylontech' } });
    const felicity = refBuilds({ brands: { battery: 'felicity' } });
    const hisense = refBuilds({ brands: { battery: 'hisense' } });
    expect(felicity[1].totalCost).not.toBe(pylontech[1].totalCost);
    expect(hisense[1].totalCost).not.toBe(pylontech[1].totalCost);
    expect(felicity[1].parts.some((p) => p.priceId === 'felicity-5k')).toBe(true);
    expect(hisense[1].parts.some((p) => p.priceId === 'hisense-5k')).toBe(true);
  });

  it('an unpriced brand contributes nothing and flags the build', () => {
    const builds = refBuilds({ brands: { inverter: 'victron' } });
    expect(builds[1].excludesUnpriced).toBe(true);
    expect(builds[1].unpricedParts).toContain('inverter');
    // No part is ever priced at ₦0: the unpriced inverter is absent, not zeroed.
    expect(builds[1].parts.every((p) => p.cost > 0)).toBe(true);
    expect(builds[1].parts.filter((p) => p.priceId === 'victron').length).toBe(0);
    expect(builds[1].notes.join(' ')).toMatch(/Excludes unpriced items: inverter/);
    // The build still prices everything else: panels + battery + install.
    expect(builds[1].totalCost).toBeGreaterThan(1000000);
  });

  it('never prices a part at ₦0 when a price entry is missing (F1/F4)', () => {
    // The legacy ₦0 paths are gone with the F1 flip; the unified
    // path flags a missing part instead of zeroing it. A price map
    // with no Jinko 650 W must leave the panels out and say so.
    const { 'jinko-650': _dropped, ...noPanels } = priceMap;
    const load = calcLoad(referenceLoad());
    const need = sizeNeed(load.dailyKwh, idleKwhPerDay(50), 0.5, 4.1);
    const builds = optimizeBuilds(load, need, noPanels);
    const balanced = builds[1];
    expect(balanced.parts.every((p) => p.cost > 0)).toBe(true);
    expect(balanced.parts.filter((p) => p.priceId === 'jinko-650')).toHaveLength(0);
    expect(balanced.panels).toBe(0);
    expect(balanced.unpricedParts).toContain('solar panels');
    expect(balanced.excludesUnpriced).toBe(true);
    expect(balanced.notes.join(' ')).toMatch(/Excludes unpriced items: solar panels/);
  });

  it('panel count follows the selected panel watts: 615 W needs 5 panels, 650 W needs 4', () => {
    const w650 = refBuilds({ brands: { panel: 'jinko-650' } });
    const w615 = refBuilds({ brands: { panel: 'jinko-615' } });
    expect(w650[1].panels).toBe(4);
    expect(w615[1].panels).toBe(5);
    expect(w615[1].pvKwp).toBeCloseTo(3.1, 1);
  });

  it('named systems do not move with brand selection', () => {
    const medium = systems.find((s) => s.id === 'medium')!;
    const before = installedCost(medium, priceMap).total;
    // Brand builds reprice; the named system is priced again after them.
    refBuilds({ brands: { inverter: 'deye', battery: 'pylontech', panel: 'jinko' } });
    refBuilds({ brands: { inverter: 'victron', battery: 'dyness', panel: 'trina' } });
    expect(installedCost(medium, priceMap).total).toBe(before);
  });
});

describe('installer-average basis (one switch, never mixed)', () => {
  it('prices the reference Balanced build at ₦2,610,000 on the installer basis', () => {
    // Phase 1A hand-computed installer leg: 5x 615 W ₦675,000 +
    // 6 kVA generic ₦570,000 + 5.12 kWh generic ₦665,600 (parts
    // ₦1,910,600); same BoS/install/delivery/VAT as retail.
    const load = calcLoad(referenceLoad());
    const need = sizeNeed(load.dailyKwh, idleKwhPerDay(50), 0.5, 4.1);
    const builds = optimizeBuilds(load, need, priceMap, undefined, { basis: 'installer' });
    expect(builds[1].basis).toBe('installer');
    expect(builds[1].panels).toBe(5);
    expect(builds[1].parts.some((p) => p.priceId === 'hybrid-installer-avg')).toBe(true);
    expect(builds[1].parts.some((p) => p.priceId === 'lifepo4-installer-avg')).toBe(true);
    expect(builds[1].parts.some((p) => p.priceId === 'jinko-615')).toBe(true);
    expect(builds[1].totalCost).toBe(2610000);
  });

  it('never mixes the bases in one total', () => {
    const load = calcLoad(referenceLoad());
    const need = sizeNeed(load.dailyKwh, idleKwhPerDay(50), 0.5, 4.1);
    const retail = optimizeBuilds(load, need, priceMap, undefined, { basis: 'retail', brands: {} });
    const installer = optimizeBuilds(load, need, priceMap, undefined, { basis: 'installer' });
    const retailIds = retail[1].parts.map((p) => p.priceId);
    const installerIds = installer[1].parts.map((p) => p.priceId);
    expect(retailIds).not.toContain('lifepo4-installer-avg');
    expect(retailIds).not.toContain('hybrid-installer-avg');
    expect(installerIds).not.toContain('pylontech-uf5000');
    expect(installerIds).not.toContain('deye-6k');
  });
});

describe('tubular battery class (E3)', () => {
  it('a tubular build needs more nameplate kWh for the same night energy', () => {
    const load = calcLoad(referenceLoad());
    const need = sizeNeed(load.dailyKwh, idleKwhPerDay(50), 0.5, 4.1);
    const lithium = optimizeBuilds(load, need, priceMap, undefined, { brands: { battery: 'pylontech' } });
    const tubular = optimizeBuilds(load, need, priceMap, undefined, { brands: { battery: 'tubular' } });
    expect(tubular[1].batteryClass).toBe('tubular');
    expect(tubular[1].batteryKwh).toBe(7.6);
    expect(tubular[1].batteryKwh).toBeGreaterThan(lithium[1].batteryKwh);
    expect(tubular[1].parts.some((p) => p.priceId === 'tubular-installer-avg')).toBe(true);
  });

  it('states the tubular usable fraction in the battery note, dynamically', () => {
    const load = calcLoad(referenceLoad());
    const need = sizeNeed(load.dailyKwh, idleKwhPerDay(50), 0.5, 4.1);
    const tubular = optimizeBuilds(load, need, priceMap, undefined, { brands: { battery: 'tubular' } });
    expect(tubular[1].notes.join(' ')).toMatch(/7.6 kWh of tubular battery/);
    expect(tubular[1].notes.join(' ')).toMatch(/3.8 kWh usable at 50% depth of discharge/);
  });

  it('replaces a tubular battery at year 4 and a lithium one at year 9', () => {
    expect(batteryLifeYearsForClass('tubular')).toBe(4);
    expect(batteryLifeYearsForClass('lithium')).toBe(9);
    const tubular = moneyProjection(5.38, 209.5, 3090000, 1250000, { batteryClass: 'tubular' });
    expect(tubular.batteryReplacementYear).toBe(4);
    expect(tubular.yearly[3].solarCost).toBeGreaterThan(tubular.yearly[2].solarCost);
    const lithium = moneyProjection(5.38, 209.5, 3090000, 1250000);
    expect(lithium.batteryReplacementYear).toBe(9);
  });
});

describe('DC-pump no-inverter path (E4)', () => {
  const dcPump: ApplianceSelection = {
    id: 'dc-pump-1hp',
    watts: 750,
    qty: 1,
    hoursPerDay: 1,
    kwhPerDay: null,
    surgeWatts: 750,
    dcOnly: true,
  };

  function dcBuilds() {
    const load = calcLoad([dcPump]);
    const need = sizeNeed(load.dailyKwh, idleKwhPerDay(0), 0.5, 4.1);
    return optimizeBuilds(load, need, priceMap);
  }

  it('sizes panels + controller only, inverter 0 kW, no inverter part', () => {
    const builds = dcBuilds();
    expect(builds).toHaveLength(3);
    for (const b of builds) {
      expect(b.inverterKw).toBe(0);
      expect(b.batteryKwh).toBe(0);
      expect(b.parts.some((p) => p.priceId === 'mppt-80a')).toBe(true);
      expect(b.parts.some((p) => p.priceId === 'jinko-650')).toBe(true);
      // The parts list is exactly panels + controller: no inverter part at all.
      expect(b.parts.map((p) => p.priceId).sort()).toEqual(['jinko-650', 'mppt-80a']);
      expect(b.notes.join(' ')).toContain(DC_ONLY_MESSAGE);
    }
    // Balanced: 2 panels by the 1.4 W-per-W pump rule.
    expect(builds[1].panels).toBe(2);
    expect(builds[1].installCost).toBe(200000);
  });

  it('never prices panels at ₦0 on the DC path when the panel price is missing (F1/F4)', () => {
    const { 'jinko-650': _dropped, ...noPanels } = priceMap;
    const load = calcLoad([dcPump]);
    const need = sizeNeed(load.dailyKwh, idleKwhPerDay(0), 0.5, 4.1);
    const builds = optimizeBuilds(load, need, noPanels);
    const balanced = builds[1];
    expect(balanced.parts.every((p) => p.cost > 0)).toBe(true);
    expect(balanced.parts.filter((p) => p.priceId === 'jinko-650')).toHaveLength(0);
    expect(balanced.unpricedParts).toContain('solar panels');
    expect(balanced.excludesUnpriced).toBe(true);
    // The controller is still priced; only the panels are excluded.
    expect(balanced.parts.some((p) => p.priceId === 'mppt-80a')).toBe(true);
  });

  it('a mixed DC + AC load still requires an inverter (normal path)', () => {
    const fridge: ApplianceSelection = {
      id: 'fridge',
      watts: 150,
      qty: 1,
      hoursPerDay: null,
      kwhPerDay: 1.2,
      surgeWatts: 600,
    };
    const load = calcLoad([dcPump, fridge]);
    expect(load.dcOnly).toBe(false);
    const need = sizeNeed(load.dailyKwh, idleKwhPerDay(50), 0.5, 4.1);
    const builds = optimizeBuilds(load, need, priceMap);
    expect(builds[1].inverterKw).toBeGreaterThan(0);
    expect(builds[1].parts.some((p) => p.priceId === 'deye-6k')).toBe(true);
    expect(builds[1].batteryKwh).toBeGreaterThan(0);
  });
});
