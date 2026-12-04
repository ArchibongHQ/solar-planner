import { describe, expect, it } from 'vitest';
import { bosCost, bosLinesFor, premadeBoxFor, sizeAtLeast, stringConfig, type BosInput } from './bos';
import systemsData from '../data/systems.json';
import pricesData from '../data/prices.json';
import type { SystemSpec } from './sizing';

const systems = systemsData.systems as unknown as SystemSpec[];
const priceNumbers: Record<string, number> = Object.fromEntries(
  pricesData.prices.map((p) => [p.id, p.price]),
);

function inputOf(system: SystemSpec): BosInput {
  return {
    kind: system.kind,
    panels: system.panels,
    batteryKwh: system.batteryKwh,
    batteryVoltageV: system.batteryVoltageV ?? null,
    inverterKw: system.inverterKw,
    continuousW: system.continuousW,
  };
}

describe('stringConfig', () => {
  it('wires 1 panel as one string', () => {
    expect(stringConfig(1)).toEqual({ series: 1, strings: 1, stringVocV: 52, arrayIscA: 13 });
  });

  it('wires 5 panels as a single string (the guide’s Medium small layout)', () => {
    expect(stringConfig(5)).toEqual({ series: 5, strings: 1, stringVocV: 260, arrayIscA: 13 });
  });

  it('wires 8 panels as 2 strings of 4', () => {
    expect(stringConfig(8)).toEqual({ series: 4, strings: 2, stringVocV: 208, arrayIscA: 26 });
  });

  it('wires 16 panels as 4 strings of 4 and 32 as 8 strings of 4', () => {
    expect(stringConfig(16).strings).toBe(4);
    expect(stringConfig(32).strings).toBe(8);
    expect(stringConfig(32).arrayIscA).toBe(104);
  });
});

describe('sizeAtLeast', () => {
  it('picks the smallest standard size at or above the value', () => {
    expect(sizeAtLeast(14.95, [16, 20, 25, 32])).toBe(16);
    expect(sizeAtLeast(29.9, [16, 20, 25, 32, 40])).toBe(32);
    expect(sizeAtLeast(119.6, [100, 125, 160])).toBe(125);
    expect(sizeAtLeast(300, [100, 125, 160])).toBeNull();
  });
});

describe('bosLinesFor', () => {
  it('returns no lines for plug-in kits or out-of-scope designs', () => {
    expect(bosLinesFor(inputOf(systems[0]), priceNumbers)).toEqual([]);
    expect(bosLinesFor(inputOf(systems[1]), priceNumbers)).toEqual([]);
    expect(bosLinesFor(inputOf(systems[6]), priceNumbers)).toEqual([]);
  });

  it('sizes Medium small from the guide’s own numbers', () => {
    const lines = bosLinesFor(inputOf(systems[2]), priceNumbers);
    const byId = Object.fromEntries(lines.map((l) => [l.id, l]));
    // 5 panels, one string: no combiner box.
    expect(byId['combiner']).toBeUndefined();
    // Array Isc 13 A × 1.15 → 16 A breaker; the marketplace 32 A
    // Tomzn is the default now — the 63 A Suntree is the oversized
    // alternative, and the flagged “Chint” is never the default.
    expect(byId['dc-breaker'].spec).toContain('16A');
    expect(byId['dc-breaker'].options[0].priceId).toBe('dcbreaker-32a-tomzn');
    expect(byId['dc-breaker'].options.map((o) => o.id)).toContain('chint-flag');
    expect(byId['dc-breaker'].defaultOptionId).not.toBe('chint-flag');
    // 24 V battery: 5.12 kWh ÷ 24 V ≈ 213 Ah vs 137.5 A inverter draw
    // → 300 A MCCB, and nothing above 250 A is stocked.
    expect(byId['battery-breaker'].spec).toContain('300A');
    expect(byId['battery-breaker'].options[0].cost).toBeNull();
    // 2,640 W ÷ 230 V × 1.25 → 16 A AC breaker; the Schneider Easy9
    // is the default now — 16 A breakers are stocked on the marketplaces.
    expect(byId['ac-mcb'].spec).toContain('16A');
    expect(byId['ac-mcb'].options[0].priceId).toBe('acbreaker-16a-schneider');
    // DC SPD: 260 V string × 1.25 → 500 V rating; the Feeo unit is
    // the default now — the cheapest in the safe branded band.
    expect(byId['dc-spd'].spec).toContain('500');
    expect(byId['dc-spd'].options[0].priceId).toBe('spd-dc-feeo');
    expect(byId['dc-spd'].defaultOptionId).not.toBe('generic-7k');
    // 6 mm² cable: 30 m at Fouani's ₦1,800/m.
    expect(byId['cable-6mm'].options[0].cost).toBe(54000);
    // Earth is three lines now: rod and busbar priced, wire unpriced
    // (no per-metre price anywhere — only a ₦250,000 roll).
    expect(byId['earth-rod'].options[0].cost).toBe(8000);
    expect(byId['earth-wire'].options[0].cost).toBeNull();
    expect(byId['earth-busbar'].options[0].cost).toBe(9000);
  });

  it('prices Medium small’s BoS at ₦131,695.56 with 8 unpriced lines', () => {
    const lines = bosLinesFor(inputOf(systems[2]), priceNumbers);
    const total = bosCost(lines);
    expect(total.cost).toBeCloseTo(131695.56, 2);
    expect(total.unpricedCount).toBe(8);
    expect(total.excludedCount).toBe(0);
  });

  it('adds a combiner box for Medium’s two strings and leaves the big breakers unpriced', () => {
    const lines = bosLinesFor(inputOf(systems[3]), priceNumbers);
    const byId = Object.fromEntries(lines.map((l) => [l.id, l]));
    expect(byId['combiner']).toBeDefined();
    expect(byId['combiner'].spec).toContain('4-way');
    expect(byId['combiner'].spec).toContain('1 box');
    expect(byId['combiner'].options[0].cost).toBe(170000);
    expect(byId['dc-breaker'].spec).toContain('32A');
    // 10.24 kWh / 48 V ≈ 213 Ah × 1.25 → 300 A MCCB: nothing above 250 A stocked.
    expect(byId['battery-breaker'].options[0].cost).toBeNull();
    // 4,800 W ÷ 230 V × 1.25 → 32 A AC breaker: only 20 A stocked.
    expect(byId['ac-mcb'].options[0].cost).toBeNull();
    const total = bosCost(lines);
    expect(total.cost).toBeCloseTo(293695.56, 2);
    expect(total.unpricedCount).toBe(9);
  });

  it('prices two combiner boxes for Large’s eight strings', () => {
    const lines = bosLinesFor(inputOf(systems[5]), priceNumbers);
    const byId = Object.fromEntries(lines.map((l) => [l.id, l]));
    expect(byId['combiner'].spec).toContain('2 boxes');
    expect(byId['combiner'].options[0].cost).toBe(340000);
    expect(byId['dc-breaker'].spec).toContain('125A');
    expect(byId['dc-breaker'].options[0].priceId).toBe('dcbreaker-125a-tomzn');
  });

  it('offers labelled 125 A MCCBs for a small 48 V battery', () => {
    // Synthetic small build: 2.56 kWh / 48 V ≈ 53 Ah, 2 kW inverter
    // → 80 A MCCB, so the ≤125 A branch applies.
    const input: BosInput = {
      kind: 'built',
      panels: 2,
      batteryKwh: 2.56,
      batteryVoltageV: 48,
      inverterKw: 2,
      continuousW: 1600,
    };
    const lines = bosLinesFor(input, priceNumbers);
    const byId = Object.fromEntries(lines.map((l) => [l.id, l]));
    expect(byId['battery-breaker'].spec).toContain('80A');
    expect(byId['battery-breaker'].options[0].priceId).toBe('dcbreaker-125a-jiji');
    expect(byId['battery-breaker'].options.map((o) => o.id)).toContain('fee-125a');
    // Same build needs a 16 A AC breaker: the Schneider Easy9 is the default.
    expect(byId['ac-mcb'].options[0].priceId).toBe('acbreaker-16a-schneider');
  });

  it('every priced BoS option refers to a price on file', () => {
    for (const system of systems) {
      for (const line of bosLinesFor(inputOf(system), priceNumbers)) {
        for (const opt of line.options) {
          if (opt.priceId != null) {
            expect(
              priceNumbers[opt.priceId],
              `${system.id}/${line.id}/${opt.id} has a price`,
            ).toBeDefined();
            expect(opt.cost).not.toBeNull();
          }
        }
      }
    }
  });

  it('an excluded line drops out of the total', () => {
    const lines = bosLinesFor(inputOf(systems[2]), priceNumbers);
    const total = bosCost(lines, { 'cable-6mm': null });
    expect(total.cost).toBeCloseTo(131695.56 - 54000, 2);
    expect(total.excludedCount).toBe(1);
  });

  it('an alternative option reprices the line', () => {
    const lines = bosLinesFor(inputOf(systems[2]), priceNumbers);
    const total = bosCost(lines, { 'ac-spd': { optionId: 'suntree-385v' } });
    expect(total.cost).toBeCloseTo(131695.56 - 6896.56 + 15000, 2);
  });

  it('the pre-made box is the Ventum box, and its coverage is unverified', () => {
    const box = premadeBoxFor(inputOf(systems[2]), priceNumbers);
    expect(box).not.toBeNull();
    expect(box!.cost).toBe(40000);
    expect(box!.priceId).toBe('premade-box');
    expect(box!.options.map((o) => o.id)).toEqual(['ventum-40k', 'konga-82k']);
    expect(box!.defaultOptionId).toBe('ventum-40k');
    // The Ventum listing states the surge rating (1000 V / 40 kA) but
    // not its breaker amperages, so coverage cannot be verified from
    // the listing alone — the individual components stay recommended.
    expect(box!.coversBuild).toBe(false);
    expect(box!.recommended).toBe(false);
    expect(box!.recommendation).toContain('does not state its breaker amperages');
    expect(box!.contents.map((c) => c.component)).toContain('Voltage protector (AVS)');
  });
});
