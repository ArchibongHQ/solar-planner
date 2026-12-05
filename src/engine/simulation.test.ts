import { describe, expect, it } from 'vitest';
import { calcLoad, DEFAULT_RULES, type SystemSpec } from './sizing';
import {
  applianceKwAt,
  clockLabel,
  findEvCharger,
  simulateDay,
  solarCurve,
  STEPS_PER_DAY,
} from './simulation';
import { defaultState, selectionsOf } from '../lib/planner';
import systemsData from '../data/systems.json';

const SYSTEMS = systemsData.systems as unknown as SystemSpec[];
const msmall = SYSTEMS.find((s) => s.id === 'msmall')!;
const tiny = SYSTEMS.find((s) => s.id === 'tiny')!;
const SUN = 4.1; // FCT, Abuja, worst month (August)
const NIGHT = 0.5; // "about even, day and night"

/** The approved load: 8 bulbs, 3 fans, TV, decoder+router, laptop, phones, fridge. */
const referenceLoad = calcLoad(selectionsOf(defaultState()));

describe('simulateDay — the reference load on Medium small', () => {
  it('reproduces the planner figures', () => {
    expect(referenceLoad.dailyKwh).toBeCloseTo(5.38, 2);
    expect(referenceLoad.peakW).toBe(660);
    expect(referenceLoad.surgeW).toBe(1110);
  });

  it('solar total is exactly PV x sun hours x system loss', () => {
    const sim = simulateDay(referenceLoad, msmall, SUN, NIGHT);
    expect(sim.solarKwh).toBeCloseTo(3.25 * 4.1 * 0.75, 6);
    expect(sim.steps).toHaveLength(STEPS_PER_DAY);
  });

  it('balances energy: solar = load served + spare + battery delta + losses', () => {
    const sim = simulateDay(referenceLoad, msmall, SUN, NIGHT);
    const right =
      sim.loadServedKwh + sim.spareKwh + sim.batteryDeltaKwh + sim.lossesKwh;
    expect(sim.solarKwh).toBeCloseTo(right, 6);
  });

  it('serves the whole load — day totals match the planner', () => {
    const sim = simulateDay(referenceLoad, msmall, SUN, NIGHT);
    // Load + inverter idle (50 W x 24 h = 1.2 kWh).
    expect(sim.loadKwh).toBeCloseTo(5.38 + 1.2, 2);
    expect(sim.shortfallKwh).toBeCloseTo(0, 9);
    expect(sim.loadServedKwh).toBeCloseTo(sim.loadKwh, 9);
  });

  it('keeps the battery inside its usable band and ends where it started', () => {
    const sim = simulateDay(referenceLoad, msmall, SUN, NIGHT);
    expect(sim.minSocPct).toBeCloseTo(20, 9);
    for (const step of sim.steps) {
      expect(step.socPct).toBeGreaterThanOrEqual(20 - 1e-9);
      expect(step.socPct).toBeLessThanOrEqual(100 + 1e-9);
    }
    // Steady state: the day ends within a point and a half of where it started.
    expect(Math.abs(sim.endSocPct - sim.startSocPct)).toBeLessThan(1.5);
    // It charges by day and discharges at night.
    const noon = sim.steps[Math.floor((12 * 60) / 15)];
    const midnight = sim.steps[0];
    expect(noon.solarKw).toBeGreaterThan(1);
    expect(midnight.solarKw).toBe(0);
  });

  it('the battery charges when solar beats the load', () => {
    const sim = simulateDay(referenceLoad, msmall, SUN, NIGHT);
    const midday = sim.steps.filter((s) => s.minute >= 600 && s.minute < 780);
    expect(midday.some((s) => s.batteryKw > 0)).toBe(true);
    const night = sim.steps.filter((s) => s.minute >= 1200 || s.minute < 360);
    expect(night.some((s) => s.batteryKw < 0)).toBe(true);
    expect(sim.batteryChargedKwh).toBeGreaterThan(0);
    expect(sim.batteryDischargedKwh).toBeGreaterThan(0);
  });
});

describe('solarCurve', () => {
  it('is a bell: zero at night, peaking at midday', () => {
    const curve = solarCurve(3.25, SUN);
    expect(curve).toHaveLength(STEPS_PER_DAY);
    expect(curve[0]).toBe(0); // 00:00
    expect(curve[Math.floor((12 * 60) / 15)]).toBeGreaterThan(curve[Math.floor((9 * 60) / 15)]);
    expect(curve[Math.floor((9 * 60) / 15)]).toBeGreaterThan(0);
    expect(curve[Math.floor((20 * 60) / 15)]).toBe(0);
  });

  it('totals nothing for no panels', () => {
    expect(solarCurve(0, SUN).every((v) => v === 0)).toBe(true);
  });
});

describe('applianceKwAt', () => {
  it('runs the fridge flat all day', () => {
    const fridge = referenceLoad.items.find((a) => a.id === 'fridge')!;
    expect(applianceKwAt(fridge, 120, NIGHT)).toBeCloseTo(1.2 / 24, 9);
    expect(applianceKwAt(fridge, 720, NIGHT)).toBeCloseTo(1.2 / 24, 9);
  });

  it('splits timed loads by the night share and totals to the daily kWh', () => {
    let dayKwh = 0;
    let nightKwh = 0;
    for (let m = 0; m < 1440; m += 15) {
      const kw = referenceLoad.items.reduce(
        (s, a) => s + applianceKwAt(a, m, NIGHT),
        0,
      );
      if (m >= 360 && m < 1080) dayKwh += kw * 0.25;
      else nightKwh += kw * 0.25;
    }
    expect(dayKwh + nightKwh).toBeCloseTo(referenceLoad.dailyKwh, 6);
    // Even split: half the timed energy by day, half by night.
    expect(dayKwh).toBeCloseTo(referenceLoad.dailyKwh / 2, 1);
    expect(nightKwh).toBeCloseTo(referenceLoad.dailyKwh / 2, 1);
  });
});

describe('shortfall is honest, not hidden', () => {
  it('a Tiny kit cannot carry the fridge through the night', () => {
    const sim = simulateDay(referenceLoad, tiny, SUN, NIGHT);
    expect(sim.shortfallKwh).toBeGreaterThan(0);
    expect(sim.loadServedKwh).toBeLessThan(sim.loadKwh);
  });

  it('an empty load only runs the inverter idle', () => {
    const empty = calcLoad([]);
    const sim = simulateDay(empty, msmall, SUN, NIGHT);
    expect(sim.loadKwh).toBeCloseTo(1.2, 9);
    expect(sim.shortfallKwh).toBeCloseTo(0, 9);
    expect(sim.solarKwh).toBeCloseTo(3.25 * 4.1 * 0.75, 6);
  });
});

describe('helpers', () => {
  it('formats the clock', () => {
    expect(clockLabel(0)).toBe('00:00');
    expect(clockLabel(720)).toBe('12:00');
    expect(clockLabel(1439)).toBe('23:59');
  });

  it('finds no EV charger in the reference load', () => {
    expect(findEvCharger(referenceLoad)).toBeNull();
  });

  it('finds an EV charger when one is added', () => {
    const withEv = calcLoad([
      ...referenceLoad.items,
      {
        id: 'ev',
        name: 'EV charger, slow',
        watts: 2300,
        qty: 1,
        hoursPerDay: 4,
        kwhPerDay: null,
        surgeWatts: 0,
      },
    ]);
    const ev = findEvCharger(withEv);
    expect(ev?.id).toBe('ev');
    expect(DEFAULT_RULES.batUse).toBe(0.8);
  });
});

describe('simulateDay — battery class and duty factor (E1/E3)', () => {
  it('a tubular battery floors at 50% SOC, lithium at 20%', () => {
    const lithium = simulateDay(referenceLoad, msmall, SUN, NIGHT);
    expect(lithium.minSocPct).toBeCloseTo(20, 9);
    const tubular = simulateDay(referenceLoad, msmall, SUN, NIGHT, DEFAULT_RULES, 'tubular');
    expect(tubular.minSocPct).toBeCloseTo(50, 9);
    for (const step of tubular.steps) {
      expect(step.socPct).toBeGreaterThanOrEqual(50 - 1e-9);
    }
  });

  it('the load curve totals the duty-adjusted daily kWh for an AC load', () => {
    // ac15 alone: 3.63 kWh/day duty-adjusted + 50 W idle x 24 h = 4.83 kWh.
    const load = calcLoad([
      {
        id: 'ac15',
        watts: 1100,
        qty: 1,
        hoursPerDay: 6,
        kwhPerDay: null,
        surgeWatts: 2500,
        isAC: true,
        acKind: 'inverter',
      },
    ]);
    const sim = simulateDay(load, msmall, SUN, NIGHT);
    expect(sim.loadKwh).toBeCloseTo(4.83, 2);
    expect(sim.shortfallKwh).toBeCloseTo(0, 9);
    expect(sim.loadServedKwh).toBeCloseTo(sim.loadKwh, 9);
  });
});
