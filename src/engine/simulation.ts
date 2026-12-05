/**
 * Solar Planner by ArchibongHQ — day simulation engine.
 *
 * Pure functions only: no UI, no network, no storage. Given a load and a
 * named system, it models one day in 15-minute steps — the same figures
 * the planner sizes from, so the dashboard can never contradict the plan.
 *
 * Method:
 *  - Solar: a half-sine bell from 06:00 to 18:00, peaking at midday.
 *    The 15-minute values are scaled so the day's total is exactly
 *    PV kWp x sun hours x system loss (the same total the sizing engine
 *    sizes from). Worst-month sun hours, so this is the dullest day of
 *    the year, not a bright one.
 *  - Load: each appliance is spread over the day by the usage setting.
 *    Fridges and freezers run flat (their compressor cycles). Timed
 *    appliances split their hours between the 06:00–18:00 day window
 *    and the night, in proportion to the night share — so the curve's
 *    total is exactly the planner's daily kWh. The inverter's idle
 *    draw is flat, all day.
 *  - Battery: charges when solar beats the load, discharges at night.
 *    Only the usable share (the class's depth-of-discharge fraction)
 *    can be drawn — the battery never drops below its floor.
 *    Charging loses the round-trip loss (3%). When the battery is
 *    full the spare solar is unused (planned off-grid: there is
 *    nowhere to export it), and when it is empty the unserved load
 *    is recorded as a shortfall, never hidden.
 *  - The day starts at the steady state: the simulation is run once
 *    from a full battery at midnight, and the day that is returned
 *    starts at the state of charge that run ended at — so the battery
 *    ends the day where it started, like a real day after a sunny one.
 *
 * Energy balance, every step: solar = load served + spare + battery
 * delta + charging losses. The tests check it exactly.
 */

import {
  batteryDodFraction,
  DEFAULT_RULES,
  dutyFactorFor,
  lineKwh,
  type ApplianceSelection,
  type BatteryClass,
  type LoadSummary,
  type SizingRules,
  type SystemSpec,
} from './sizing';

export const STEP_MINUTES = 15;
export const STEPS_PER_DAY = (24 * 60) / STEP_MINUTES;
export const DAY_START_MINUTE = 6 * 60;
export const DAY_END_MINUTE = 18 * 60;

/** Daylight window length, hours (06:00–18:00). */
const DAYLIGHT_HOURS = (DAY_END_MINUTE - DAY_START_MINUTE) / 60;

export interface DayStep {
  /** Minutes after midnight at the start of this step. */
  minute: number;
  /** Solar power available in this step, kW (bell-curve potential). */
  solarKw: number;
  /** Load in this step, kW, including the inverter's idle draw. */
  loadKw: number;
  /** Battery power, kW: positive while charging, negative while discharging. */
  batteryKw: number;
  /** State of charge at the end of this step, % of nominal capacity. */
  socPct: number;
  /** Solar potential so far, kWh. */
  solarKwhSoFar: number;
  /** Load actually served so far, kWh. */
  loadKwhSoFar: number;
  /** Solar not used in this step (battery full), kW. */
  spareKw: number;
  /** Load not served in this step (battery empty), kW. */
  shortfallKw: number;
}

export interface DaySimulation {
  steps: DayStep[];
  /** Solar potential for the day, kWh (= PV kWp x sun hours x system loss). */
  solarKwh: number;
  /** Solar actually taken by the inverter, kWh (potential minus spare). */
  solarProducedKwh: number;
  /** Load for the day, kWh, including inverter idle. */
  loadKwh: number;
  /** Load actually served, kWh (load minus shortfall). */
  loadServedKwh: number;
  /** Energy pushed into the battery (gross), kWh. */
  batteryChargedKwh: number;
  /** Energy drawn from the battery, kWh. */
  batteryDischargedKwh: number;
  /** Charging losses, kWh. */
  lossesKwh: number;
  /** Solar unused because the battery was full, kWh. */
  spareKwh: number;
  /** Load unserved because the battery was empty, kWh. */
  shortfallKwh: number;
  /** Battery energy change over the day, kWh (charged net minus discharged). */
  batteryDeltaKwh: number;
  startSocPct: number;
  endSocPct: number;
  /** Lowest SOC the battery is allowed to reach, % (the floor at the class's depth-of-discharge fraction). */
  minSocPct: number;
}

/**
 * Power of one appliance at a minute of the day, kW.
 * Flat items (fridge, freezer) run evenly all day. Timed items split
 * their hours between the day window and the night, in proportion to
 * the night share.
 */
export function applianceKwAt(
  a: ApplianceSelection,
  minute: number,
  nightShare: number,
): number {
  if (a.kwhPerDay != null) return (a.kwhPerDay * a.qty) / 24;
  // The duty factor applies here too, so the curve's total is exactly
  // the planner's daily kWh (lineKwh applies the same factor).
  const hours = (a.hoursPerDay ?? 0) * dutyFactorFor(a);
  const inDay = minute >= DAY_START_MINUTE && minute < DAY_END_MINUTE;
  const windowHours = inDay ? hours * (1 - nightShare) : hours * nightShare;
  return (a.watts * a.qty * windowHours) / (DAYLIGHT_HOURS * 1000);
}

/** Load of the whole home at a minute of the day, kW, idle included. */
export function loadKwAt(
  load: LoadSummary,
  idleW: number,
  minute: number,
  nightShare: number,
): number {
  let kw = idleW / 1000;
  for (const a of load.items) kw += applianceKwAt(a, minute, nightShare);
  return kw;
}

/**
 * The solar bell curve as 96 fifteen-minute values, kW, scaled so the
 * day's total is exactly `pvKwp * sunHours * pvLoss` kWh.
 */
export function solarCurve(
  pvKwp: number,
  sunHours: number,
  rules: SizingRules = DEFAULT_RULES,
): number[] {
  const totalKwh = pvKwp * sunHours * rules.pvLoss;
  const raw: number[] = [];
  let rawSum = 0;
  for (let i = 0; i < STEPS_PER_DAY; i++) {
    const mid = (i + 0.5) * STEP_MINUTES;
    let v = 0;
    if (mid >= DAY_START_MINUTE && mid < DAY_END_MINUTE) {
      v = Math.sin((Math.PI * (mid - DAY_START_MINUTE)) / (DAY_END_MINUTE - DAY_START_MINUTE));
    }
    raw.push(v);
    rawSum += v;
  }
  if (rawSum <= 0 || totalKwh <= 0) return raw.map(() => 0);
  // Scale so sum(kw) * 0.25h = totalKwh exactly.
  const scale = totalKwh / (rawSum * (STEP_MINUTES / 60));
  return raw.map((v) => v * scale);
}

/** One pass of the day starting from a given stored energy, kWh. */
function runPass(
  load: LoadSummary,
  system: SystemSpec,
  solar: number[],
  nightShare: number,
  startStoredKwh: number,
  rules: SizingRules,
  batteryClass: BatteryClass = 'lithium',
): { steps: DayStep[]; endStoredKwh: number; totals: Omit<DaySimulation, 'steps' | 'startSocPct' | 'endSocPct' | 'minSocPct'> } {
  const dtH = STEP_MINUTES / 60;
  const capacity = system.batteryKwh;
  // The usable share comes from the battery class (one shared
  // definition — see usableKwh in sizing.ts), not a hardcoded
  // fraction here. Tubular uses its own fraction; lithium uses the
  // rules' usable share, which defaults to the lithium fraction.
  const usableFraction =
    batteryClass === 'tubular' ? batteryDodFraction('tubular') : rules.batUse;
  const minStored = capacity * (1 - usableFraction);
  const chargeFactor = 1 - rules.batLoss;
  let stored = startStoredKwh;

  const steps: DayStep[] = [];
  let solarKwhSoFar = 0;
  let loadKwhSoFar = 0;
  let charged = 0;
  let discharged = 0;
  let losses = 0;
  let spare = 0;
  let shortfall = 0;

  for (let i = 0; i < STEPS_PER_DAY; i++) {
    const minute = i * STEP_MINUTES;
    const solarKw = solar[i];
    const loadKw = loadKwAt(load, system.idleW, minute, nightShare);
    let batteryKw = 0;
    let spareKw = 0;
    let shortfallKw = 0;

    if (capacity > 0) {
      const surplus = solarKw - loadKw;
      if (surplus >= 0) {
        // Charge what fits; the rest is spare (off-grid, nowhere to send it).
        const roomKw = Math.max(0, (capacity - stored) / (dtH * chargeFactor));
        const chargeKw = Math.min(surplus, roomKw);
        batteryKw = chargeKw;
        spareKw = surplus - chargeKw;
        stored += chargeKw * dtH * chargeFactor;
        charged += chargeKw * dtH;
        losses += chargeKw * dtH * rules.batLoss;
        spare += spareKw * dtH;
      } else {
        const deficit = -surplus;
        const availableKw = Math.max(0, (stored - minStored) / dtH);
        const dischargeKw = Math.min(deficit, availableKw);
        batteryKw = -dischargeKw;
        shortfallKw = deficit - dischargeKw;
        stored -= dischargeKw * dtH;
        discharged += dischargeKw * dtH;
        shortfall += shortfallKw * dtH;
      }
      // Clamp against float drift; the battery never leaves [floor, full].
      stored = Math.min(capacity, Math.max(minStored, stored));
    } else {
      // No battery at all: everything after sunset is unserved.
      shortfallKw = Math.max(0, loadKw - solarKw);
      spareKw = Math.max(0, solarKw - loadKw);
      shortfall += shortfallKw * dtH;
      spare += spareKw * dtH;
    }

    solarKwhSoFar += solarKw * dtH;
    loadKwhSoFar += (loadKw - shortfallKw) * dtH;
    steps.push({
      minute,
      solarKw,
      loadKw,
      batteryKw,
      socPct: capacity > 0 ? (stored / capacity) * 100 : 0,
      solarKwhSoFar,
      loadKwhSoFar,
      spareKw,
      shortfallKw,
    });
  }

  const solarKwh = solar.reduce((s, kw) => s + kw * dtH, 0);
  const loadKwh =
    load.items.reduce((s, a) => s + lineKwh(a), 0) + (system.idleW * 24) / 1000;
  return {
    steps,
    endStoredKwh: stored,
    totals: {
      solarKwh,
      solarProducedKwh: solarKwh - spare,
      loadKwh,
      loadServedKwh: loadKwhSoFar,
      batteryChargedKwh: charged,
      batteryDischargedKwh: discharged,
      lossesKwh: losses,
      spareKwh: spare,
      shortfallKwh: shortfall,
      batteryDeltaKwh: charged * chargeFactor - discharged,
    },
  };
}

/**
 * Simulate one day for a load on a named system. Pure: the same inputs
 * always give the same day. The day starts at its steady state — a
 * settling pass from a full battery first, so the returned day starts
 * where it ends.
 */
export function simulateDay(
  load: LoadSummary,
  system: SystemSpec,
  sunHours: number,
  nightShare: number,
  rules: SizingRules = DEFAULT_RULES,
  batteryClass: BatteryClass = 'lithium',
): DaySimulation {
  const solar = solarCurve(system.pvKwp, sunHours, rules);
  const capacity = system.batteryKwh;
  const usableFraction =
    batteryClass === 'tubular' ? batteryDodFraction('tubular') : rules.batUse;
  const minSocPct = (1 - usableFraction) * 100;

  if (capacity <= 0) {
    const pass = runPass(load, system, solar, nightShare, 0, rules, batteryClass);
    return { ...pass.totals, steps: pass.steps, startSocPct: 0, endSocPct: 0, minSocPct };
  }

  // Settling pass: start full at midnight, see where the day ends.
  const settling = runPass(load, system, solar, nightShare, capacity, rules, batteryClass);
  const startStored = settling.endStoredKwh;
  const pass = runPass(load, system, solar, nightShare, startStored, rules, batteryClass);
  return {
    ...pass.totals,
    steps: pass.steps,
    startSocPct: (startStored / capacity) * 100,
    endSocPct: (pass.endStoredKwh / capacity) * 100,
    minSocPct,
  };
}

/** Clock label for a minute of the day, e.g. 720 -> "12:00". */
export function clockLabel(minute: number): string {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** Find an EV charger among the load items, if the user added one. */
export function findEvCharger(load: LoadSummary): ApplianceSelection | null {
  return (
    load.items.find(
      (a) => a.id === 'ev' || (a.name ?? '').toLowerCase().includes('ev charger'),
    ) ?? null
  );
}
