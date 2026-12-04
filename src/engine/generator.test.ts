import { describe, expect, it } from 'vitest';
import {
  GENERATORS,
  generatorFits,
  generatorSetupItems,
  graduateTo,
  pickableGenerators,
} from './generator';
import { calcLoad, type ApplianceSelection } from './sizing';
import systemsData from '../data/systems.json';
import pricesData from '../data/prices.json';
import type { SystemSpec } from './sizing';

const systems = systemsData.systems as unknown as SystemSpec[];
const priceNumbers: Record<string, number> = Object.fromEntries(
  pricesData.prices.map((p) => [p.id, p.price]),
);

function gen(id: string) {
  return GENERATORS.find((g) => g.id === id)!;
}

const pt500 = () => gen('itel-power-tank-500w-1kwh-iess-05k10n');
const pt1000 = () => gen('itel-power-tank-1000');
const cola3600Plus = () => gen('cola-3600-plus');

function sel(
  id: string,
  name: string,
  watts: number,
  hours: number,
  qty = 1,
  opts: { isAC?: boolean; isBigAC?: boolean } = {},
): ApplianceSelection {
  return {
    id,
    name,
    watts,
    qty,
    hoursPerDay: hours,
    kwhPerDay: null,
    surgeWatts: 0,
    isAC: opts.isAC ?? false,
    isBigAC: opts.isBigAC ?? false,
    minTier: 0,
  };
}

describe('generatorFits', () => {
  it('a 1.5 HP AC will not run on a 500 W unit', () => {
    const load = calcLoad([
      sel('ac15', '1.5HP air conditioner', 1100, 6),
      sel('bulb', 'Bulb', 10, 6, 8),
    ]);
    const fit = generatorFits(load, pt500(), 4.1, 650);
    expect(fit.fits).toBe(false);
    expect(fit.tooBig.map((t) => t.id)).toEqual(['ac15']);
    expect(fit.tooBig[0].watts).toBe(1100);
    expect(fit.canCarry.map((c) => c.id)).toEqual(['bulb']);
  });

  it('a light load fits the Power Tank 500', () => {
    const load = calcLoad([
      sel('bulb', 'Bulb', 10, 6, 8),
      sel('fan', 'Fan', 75, 10, 1),
      sel('tv', 'TV', 80, 6),
      sel('lap', 'Laptop', 65, 8),
    ]);
    // 1 × 650 W panel: 650 × 4.1 × 0.75 ≈ 2.0 kWh solar + 0.8 kWh
    // usable battery = 2.8 kWh budget; the load is 2.23 kWh.
    const fit = generatorFits(load, pt500(), 4.1, 650);
    expect(fit.fits).toBe(true);
    expect(fit.energyShortfallKwh).toBe(0);
  });

  it('a load too energy-hungry for its capacity reports the shortfall and the biggest users', () => {
    const load = calcLoad([
      sel('cooker', 'Induction burner', 2000, 1),
      sel('fridge', 'Fridge', 150, 24),
      sel('bulb', 'Bulb', 10, 6, 8),
    ]);
    const fit = generatorFits(load, pt1000(), 4.1, 1300);
    // Cooker 2,000 W > 1,000 W output: too big. Fridge 150 W × 24 h
    // is 3.6 kWh — over the ~2.0 + 4.0 = 6.0 kWh budget? No: 2,000 Wh
    // × 0.8 = 1.6 kWh + 1,300 × 4.1 × 0.75 / 1,000 ≈ 4.0 kWh = 5.6
    // kWh budget; the load is 2 + 3.6 + 0.48 = 6.08 kWh — short.
    expect(fit.tooBig.map((t) => t.id)).toEqual(['cooker']);
    expect(fit.energyShortfallKwh).toBeGreaterThan(0);
    expect(fit.biggestEnergyUsers[0].id).toBe('fridge');
  });
});

describe('generatorSetupItems', () => {
  it('the Power Tank 1000 takes 2 panels and no cable (one is in the box)', () => {
    const { items, panelsW, total } = generatorSetupItems(pt1000(), priceNumbers);
    expect(panelsW).toBe(1300);
    expect(items.map((i) => i.name)).toEqual(['Jinko Tiger Neo 650 W solar panel']);
    expect(items[0].qty).toBe(2);
    expect(items[0].cost).toBe(156800 * 2);
    expect(items[0].note).toContain('clipped');
    expect(total).toBe(313600);
  });

  it('the Cola 3600 Plus bundle includes its panels and needs only a cable', () => {
    const { items, panelsW, total } = generatorSetupItems(cola3600Plus(), priceNumbers);
    expect(panelsW).toBe(2600);
    expect(items[0].cost).toBe(0);
    expect(items[0].note).toContain('Included in the bundle');
    expect(items[1].name).toBe('Solar cable 6 mm²');
    expect(items[1].qty).toBe(10);
    expect(items[1].cost).toBe(18000);
    expect(total).toBe(18000);
  });

  it('a generator with no stated solar input gets one panel and an honest note', () => {
    const { items, panelsW } = generatorSetupItems(pt500(), priceNumbers);
    expect(panelsW).toBe(650);
    expect(items[0].qty).toBe(1);
    expect(items[0].note).toContain('not stated');
  });
});

describe('graduateTo', () => {
  it('points a light load at the smallest fitting standard system', () => {
    // 8 bulbs + 1 fan for 6 h: 0.93 kWh/day — inside Tiny's battery
    // (0.96 kWh) and panels (0.5 kWp).
    const load = calcLoad([sel('bulb', 'Bulb', 10, 6, 8), sel('fan', 'Fan', 75, 6, 1)]);
    expect(graduateTo(load, systems, 4.1, 0.5)?.id).toBe('tiny');
  });

  it('returns null when no named system fits', () => {
    // Six 2 HP air conditioners: more than Large's five-AC design.
    const load = calcLoad([
      sel('heater', 'Water heater', 2000, 1.5),
      sel('ac2', '2HP AC', 1500, 6, 6, { isAC: true, isBigAC: true }),
    ]);
    expect(graduateTo(load, systems, 4.1, 0.5)).toBeNull();
  });
});

describe('pickableGenerators', () => {
  it('lists only priced levels, smallest to largest by capacity', () => {
    const list = pickableGenerators();
    // Every level with a capacity, an output and a price — the three
    // not-found brands (Anker, Jackery, Firman) and any level missing
    // a figure are left out.
    const expected = GENERATORS.filter(
      (g) => g.capacityWh != null && g.outputW != null && g.price != null,
    ).length;
    expect(list.length).toBe(expected);
    expect(list.length).toBeGreaterThan(25);
    for (let i = 1; i < list.length; i++) {
      expect(list[i].capacityWh!).toBeGreaterThanOrEqual(list[i - 1].capacityWh!);
    }
    expect(list[0].capacityWh).toBe(Math.min(...list.map((g) => g.capacityWh!)));
    // The two itel Tank 70/80 levels have no Wh capacity in the report
    // (listed by mAh), so they cannot be sized and are not pickable.
    expect(list.some((g) => g.id.startsWith('itel-tank-'))).toBe(false);
    // The two itel variants are both in the list.
    expect(list.some((g) => g.id === 'itel-power-tank-500w-1kwh-iess-05k10n')).toBe(true);
    expect(list.some((g) => g.id === 'itel-power-tank-1000')).toBe(true);
  });
});
