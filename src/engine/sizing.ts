/**
 * Solar Planner by ArchibongHQ — sizing engine.
 *
 * Pure functions only: no UI, no network, no storage. Every figure the
 * planner shows comes out of these functions, so they can be unit-tested
 * on their own.
 *
 * Method (see README.md for the full write-up):
 *  - Daily energy = sum over appliances of watts x qty x hours / 1000.
 *    Fridges and freezers use a fixed kWh/day instead, because their
 *    compressor cycles.
 *  - Peak = all running watts at once. Air conditioners count with
 *    diversity: a system only has to carry the largest N at once.
 *  - Surge = peak + the largest single motor start-up extra.
 *  - Night energy = (daily + inverter idle) x night share.
 *  - Battery needed = night energy / usable fraction (the lithium
 *    depth-of-discharge fraction by default; tubular batteries use
 *    their own fraction — see usableKwh).
 *  - PV needed = [day energy + night / (1 - battery loss)] /
 *    (worst-month sun hours x system loss).
 *  - Inverter needed = peak / 0.80 load factor.
 *  - A named system fits only when peak, surge, battery, PV and the
 *    air-conditioner limits all hold.
 */

import { bosTotalFor, type BosLine, type BosMode, type BosSelection, type PremadeBox } from './bos';

export interface ApplianceSelection {
  id: string;
  /** Display name (for "why not smaller" reasons). Falls back to the id. */
  name?: string;
  watts: number;
  qty: number;
  /** Hours a day. null when the appliance uses a fixed kwhPerDay instead. */
  hoursPerDay: number | null;
  /** Fixed daily energy (fridge, freezer). null when hoursPerDay is used. */
  kwhPerDay: number | null;
  /** Start-up draw of one unit (motor inrush). 0 when there is none. */
  surgeWatts: number;
  isAC?: boolean;
  isBigAC?: boolean;
  /**
   * Air-conditioner compressor kind, from the appliance catalogue.
   * Drives the duty factor in lineKwh (energy only — peak and surge
   * still use full running watts). Absent on non-AC items, and on
   * hand-built selections that predate the field: no factor applies.
   */
  acKind?: 'inverter' | 'non-inverter';
  /** True for DC-only items (DC solar pumps): they need no inverter. */
  dcOnly?: boolean;
  /** Smallest named-system index the item should run on (0 = Tiny). */
  minTier?: number;
}

export interface LoadSummary {
  dailyKwh: number;
  /** All running watts, every AC counted. */
  peakW: number;
  /** Peak plus the largest motor start-up extra. */
  surgeW: number;
  /** Largest single motor start-up extra (surge - running watts). */
  extraSurgeW: number;
  acCount: number;
  bigAcCount: number;
  minTier: number;
  /** True when every item in the load is DC-only (a DC-pump-only
      load): panels + controller only, no inverter, no battery. */
  dcOnly: boolean;
  items: ApplianceSelection[];
  /**
   * Night energy of the load, kWh (excluding inverter idle), when a
   * schedule or per-item WHEN choices change it from the global night
   * share. Absent = the global night share applies.
   */
  nightKwh?: number;
  /**
   * The sequential peak (baseline + largest single step) when the
   * schedule is on. Absent = the simultaneous peak applies.
   */
  sequentialPeakW?: number;
}

export interface SizingRules {
  /** Usable share of an inverter's nameplate for continuous load. */
  invLoad: number;
  /** Usable share of a battery (depth of discharge). */
  batUse: number;
  /** Energy lost in a charge/discharge round trip. */
  batLoss: number;
  /** Combined PV system loss (temperature, wiring, dust, inverter). */
  pvLoss: number;
  /** Start-up surge as a multiple of running watts for custom motors. */
  ownSurge: number;
  daysPerMonth: number;
}

export const DEFAULT_RULES: SizingRules = {
  invLoad: 0.8,
  batUse: 0.8,
  batLoss: 0.03,
  pvLoss: 0.75,
  ownSurge: 3,
  daysPerMonth: 30,
};

// ---------------------------------------------------------------------------
// Battery classes — one definition of "usable" (E3)
// ---------------------------------------------------------------------------

export type BatteryClass = 'lithium' | 'tubular';

/**
 * Depth of discharge per battery class: lithium holds four-fifths of
 * its nameplate as usable energy, tubular only half. DEFAULT_RULES
 * .batUse is the lithium default; tubular is the other class, not a
 * different rule value.
 */
export const BATTERY_DOD: Record<BatteryClass, number> = {
  lithium: 0.8,
  tubular: 0.5,
};

/** Usable fraction of nameplate capacity for a battery class. */
export function batteryDodFraction(batteryClass: BatteryClass): number {
  return BATTERY_DOD[batteryClass];
}

/**
 * Usable energy (kWh) in a battery of a given nameplate capacity and
 * class — the one shared helper every engine path uses, so sizing,
 * the optimizer, the simulation and the runtime table can never
 * disagree about what "usable" means.
 */
export function usableKwh(capacityKwh: number, batteryClass: BatteryClass = 'lithium'): number {
  return capacityKwh * BATTERY_DOD[batteryClass];
}

// ---------------------------------------------------------------------------
// Air-conditioner duty factor (E1) — energy only
// ---------------------------------------------------------------------------

/**
 * Duty factor over the counted hours: an inverter compressor
 * throttles once the room is cool, so it draws its running watts
 * for about 55% of the counted hours; a fixed-speed (non-inverter)
 * compressor cycles at about four-fifths. The counted `hours` field is
 * unchanged — the factor is applied here, not by editing hours.
 * Peak and surge still use full running watts: duty changes how
 * much energy an AC uses, not what the inverter must carry.
 */
export const AC_DUTY_FACTOR: Record<'inverter' | 'non-inverter', number> = {
  inverter: 0.55,
  'non-inverter': 0.8,
};

/** Duty factor for one appliance line: 1 when it is not an AC with a known kind. */
export function dutyFactorFor(a: ApplianceSelection): number {
  return a.acKind == null ? 1 : AC_DUTY_FACTOR[a.acKind];
}

// ---------------------------------------------------------------------------
// Copy the UI surfaces verbatim (exported so there is one wording)
// ---------------------------------------------------------------------------

/** Verdict copy for a DC-pump-only load (E4). */
export const DC_ONLY_MESSAGE =
  'no inverter needed — DC pump runs straight from panels in the daytime';

/**
 * Known surge-model limitation (C7, scoping item for the user — the
 * model is NOT redesigned here). The surge check sizes on the
 * running peak plus the largest single motor start-up extra, so a
 * worst-case simultaneous restart of two non-inverter air
 * conditioners can draw more than the model allows for.
 */
export const SURGE_MODEL_LIMIT =
  'Surge is sized on the running peak plus the largest single motor start-up. ' +
  'Two non-inverter air conditioners restarting at the same instant can draw ' +
  'up to about 5,600 W more than this model allows for.';

/** Bank-voltage guidance (C6): what a bank voltage means for growing the system. */
export interface BankVoltageGuidance {
  voltageV: number;
  headline: string;
  note: string;
  /** True when the caller flagged the documented 24 V exception. */
  documentedException: boolean;
}

/**
 * Guidance for a bank voltage. 48 V is easy to expand later; 24 V
 * has limited room to grow. The 48 V-at-3 kW-and-up rule applies to
 * RECOMMENDED configurations; Medium small is the documented 24 V
 * exception, and the caller passes `documentedException: true` where
 * it knows the system is that exception — the system is not
 * re-specced and not silently exempted. Null voltage (plug-in kits,
 * whose battery is internal) has no guidance.
 */
export function bankVoltageGuidance(
  voltageV: number | null,
  opts: { documentedException?: boolean } = {},
): BankVoltageGuidance | null {
  if (voltageV == null) return null;
  if (voltageV >= 48) {
    return {
      voltageV,
      headline: 'Easy to expand later',
      note: 'A 48 V bank takes more panels and more battery in parallel without the heavy currents a lower-voltage bank needs at the same power.',
      documentedException: false,
    };
  }
  const exception = opts.documentedException ?? false;
  return {
    voltageV,
    headline: 'Limited room to grow',
    note:
      'A 24 V bank runs high currents at this size, so adding much more panel or battery later means heavier cable and a bigger inverter step.' +
      (exception
        ? ' Documented exception: no 48 V 3.3 kW hybrid was stocked at Fouani or CDCare in the 4 Dec 2026 check, so this recommended configuration stays 24 V.'
        : ''),
    documentedException: exception,
  };
}

/** Round up to one decimal place, so a need is never understated. */
export function roundUp1(x: number): number {
  return Math.ceil(x * 10 - 1e-9) / 10;
}

/** Daily energy of one appliance line, in kWh. Air conditioners
 *  count with their duty factor (energy only — see AC_DUTY_FACTOR);
 *  fridges and freezers use their fixed kWh/day instead. */
export function lineKwh(a: ApplianceSelection): number {
  if (a.kwhPerDay != null) return a.kwhPerDay * a.qty;
  return (a.watts * a.qty * (a.hoursPerDay ?? 0) * dutyFactorFor(a)) / 1000;
}

export function calcLoad(items: ApplianceSelection[]): LoadSummary {
  const on = items.filter((a) => a.qty > 0);
  let base = 0;
  let extraSurge = 0;
  let dailyKwh = 0;
  let minTier = 0;
  let bigAcCount = 0;
  const acWatts: number[] = [];

  for (const a of on) {
    if (a.surgeWatts > 0) extraSurge = Math.max(extraSurge, a.surgeWatts - a.watts);
    if (a.isAC) {
      for (let i = 0; i < a.qty; i++) acWatts.push(a.watts);
      if (a.isBigAC) bigAcCount += a.qty;
    } else {
      base += a.watts * a.qty;
    }
    dailyKwh += lineKwh(a);
    if (a.minTier) minTier = Math.max(minTier, a.minTier);
  }

  acWatts.sort((x, y) => y - x);
  const peak = base + acWatts.reduce((s, w) => s + w, 0);
  return {
    dailyKwh,
    peakW: peak,
    surgeW: peak + extraSurge,
    extraSurgeW: extraSurge,
    acCount: acWatts.length,
    bigAcCount,
    minTier,
    dcOnly: on.length > 0 && on.every((a) => a.dcOnly === true),
    items: on,
  };
}

/** Peak watts a system has to carry, counting only its largest N ACs. */
export function peakForSystem(load: LoadSummary, acAtOnce: number): number {
  // A schedule already accounts for one-step-at-a-time (the AC is a
  // single step), so the sequential peak replaces the sum outright.
  if (load.sequentialPeakW != null) return load.sequentialPeakW;
  let base = 0;
  const acWatts: number[] = [];
  for (const a of load.items) {
    if (a.isAC) {
      for (let i = 0; i < a.qty; i++) acWatts.push(a.watts);
    } else {
      base += a.watts * a.qty;
    }
  }
  acWatts.sort((x, y) => y - x);
  return base + acWatts.slice(0, acAtOnce).reduce((s, w) => s + w, 0);
}

/** The inverter's own draw, kWh a day. */
export function idleKwhPerDay(idleW: number): number {
  return (idleW * 24) / 1000;
}

export interface EnergyNeed {
  /** Daily load + inverter idle, kWh. */
  totalKwh: number;
  /** Energy used after sunset, kWh. */
  nightKwh: number;
  /** Battery size needed (usable), kWh. */
  batteryKwh: number;
  /** Panel capacity needed, kWp. */
  pvKwp: number;
  nightShare: number;
}

export function sizeNeed(
  dailyKwh: number,
  idleKwh: number,
  nightShare: number,
  sunHours: number,
  rules: SizingRules = DEFAULT_RULES,
  /** Total night energy (load + idle) when a schedule or WHEN choices
      change it from `total × nightShare`. */
  nightKwhOverride?: number,
  /**
   * Battery class for the battery need: lithium uses rules.batUse
   * (0.8 by default); tubular uses its own 0.5 fraction, so the same
   * night energy needs more nameplate kWh.
   */
  batteryClass: BatteryClass = 'lithium',
): EnergyNeed {
  const total = dailyKwh + idleKwh;
  const night = nightKwhOverride ?? total * nightShare;
  const usableFraction = batteryClass === 'tubular' ? BATTERY_DOD.tubular : rules.batUse;
  return {
    totalKwh: total,
    nightKwh: night,
    batteryKwh: night / usableFraction,
    pvKwp: (total - night + night / (1 - rules.batLoss)) / (sunHours * rules.pvLoss),
    nightShare,
  };
}

/** Inverter nameplate needed, kW, from the running peak. */
export function inverterNeedKw(peakW: number, rules: SizingRules = DEFAULT_RULES): number {
  return peakW / 1000 / rules.invLoad;
}

export interface SystemSpec {
  id: string;
  name: string;
  tag: string;
  kind: 'kit' | 'built' | 'scope';
  inverterKw: number;
  /** Usable continuous output, W. */
  continuousW: number;
  /** Short start-up rating, W. */
  surgeW: number;
  batteryKwh: number;
  pvKwp: number;
  panels: number;
  panelWatts: number;
  roofM2: number;
  idleW: number;
  /** Nominal DC bus voltage of the battery, V. null for plug-in kits,
      whose battery is internal to the power station. */
  batteryVoltageV?: number | null;
  acMax: number;
  acAtOnce: number;
  bigAcMax: number;
  parts: { priceId: string; qty: number }[];
  blurb: string;
  notes: string[];
}

export interface FitCheck {
  fits: boolean;
  failures: string[];
}

/** The energy need against one system — its own idle draw counts. */
export function needForSystem(
  load: LoadSummary,
  system: SystemSpec,
  sunHours: number,
  nightShare: number,
  rules: SizingRules = DEFAULT_RULES,
  batteryClass: BatteryClass = 'lithium',
): EnergyNeed {
  const idleKwh = idleKwhPerDay(system.idleW);
  // A schedule or per-item WHEN choices change the load's night
  // energy; the inverter's own idle draw still follows the global
  // night share (it runs 24 h).
  const nightOverride =
    load.nightKwh == null ? undefined : load.nightKwh + idleKwh * nightShare;
  const need = sizeNeed(
    load.dailyKwh,
    idleKwh,
    nightShare,
    sunHours,
    rules,
    nightOverride,
    batteryClass,
  );
  // A DC-only load stores nothing overnight: it runs straight from
  // panels in the daytime, so its battery need is zero.
  return load.dcOnly ? { ...need, batteryKwh: 0 } : need;
}

export function systemFits(
  load: LoadSummary,
  system: SystemSpec,
  sunHours: number,
  nightShare: number,
  rules: SizingRules = DEFAULT_RULES,
  batteryClass: BatteryClass = 'lithium',
): FitCheck {
  const failures: string[] = [];
  if (system.kind === 'scope') {
    return { fits: false, failures: ['Outside the scope of this guide — needs a custom design.'] };
  }
  const need = needForSystem(load, system, sunHours, nightShare, rules, batteryClass);
  if (load.dcOnly) {
    // No inverter carries a DC-only load and no battery stores for
    // it — only the panels matter. The optimizer builds the
    // panels + controller system for it; the named-system check is
    // the panel check alone.
    if (need.pvKwp > system.pvKwp + 1e-9) {
      failures.push(
        `You need ${roundUp1(need.pvKwp)} kWp of panels. ${system.name} has ${system.pvKwp} kWp.`,
      );
    }
    return { fits: failures.length === 0, failures };
  }
  const peak = peakForSystem(load, system.acAtOnce);
  if (peak > system.continuousW + 1e-9) {
    failures.push(
      `${Math.round(peak)} W running at once is more than ${system.name}'s ${system.continuousW.toLocaleString()} W.`,
    );
  }
  if (peak + load.extraSurgeW > system.surgeW + 1e-9) {
    failures.push(
      `The start-up surge (${Math.round(peak + load.extraSurgeW)} W) is more than ${system.name} can take (${system.surgeW.toLocaleString()} W).`,
    );
  }
  if (need.batteryKwh > system.batteryKwh + 1e-9) {
    failures.push(
      `You need ${roundUp1(need.batteryKwh)} kWh of battery to get through the night. ${system.name} has ${system.batteryKwh} kWh.`,
    );
  }
  if (need.pvKwp > system.pvKwp + 1e-9) {
    failures.push(
      `You need ${roundUp1(need.pvKwp)} kWp of panels. ${system.name} has ${system.pvKwp} kWp.`,
    );
  }
  if (load.acCount > system.acMax) {
    failures.push(
      `${load.acCount} air conditioner${load.acCount > 1 ? 's are' : ' is'} more than ${system.name} is designed for (${system.acMax || 'none'}).`,
    );
  }
  if (load.bigAcCount > system.bigAcMax) {
    failures.push(`${system.name} isn't designed for a 2 HP air conditioner.`);
  }
  return { fits: failures.length === 0, failures };
}

/** Index of the smallest named system that fits, or -1 when none does. */
export function smallestFitting(
  load: LoadSummary,
  systems: SystemSpec[],
  sunHours: number,
  nightShare: number,
  rules: SizingRules = DEFAULT_RULES,
  batteryClass: BatteryClass = 'lithium',
): number {
  for (let i = load.minTier; i < systems.length; i++) {
    if (systems[i].kind === 'scope') break;
    if (systemFits(load, systems[i], sunHours, nightShare, rules, batteryClass).fits) return i;
  }
  return -1;
}

/** One line on what pushed the pick up a size. Empty when already smallest. */
export function whyNotSmaller(
  load: LoadSummary,
  smaller: SystemSpec,
  sunHours: number,
  nightShare: number,
  systems: SystemSpec[],
  rules: SizingRules = DEFAULT_RULES,
  batteryClass: BatteryClass = 'lithium',
): string {
  const smallerIndex = systems.findIndex((s) => s.id === smaller.id);
  // Prefer the item that forces the tier up — its own reason is clearest.
  const forcing = load.items.find((a) => (a.minTier ?? 0) > smallerIndex);
  if (forcing?.minTier) {
    const tierName = systems[forcing.minTier]?.name ?? 'a bigger system';
    const label = forcing.name ?? forcing.id.replace(/-/g, ' ');
    return `${label} needs ${tierName} or bigger.`;
  }
  const check = systemFits(load, smaller, sunHours, nightShare, rules, batteryClass);
  return check.failures[0] ?? '';
}

/** Equipment cost: parts + the itemised protection/cabling/earthing lines,
 *  rounded to the nearest ₦10,000. There is no percentage markup — every
 *  line is a priced part (or an honestly unpriced one, counted but not
 *  charged). A selection may exclude lines or pick alternatives, and the
 *  protection mode may be the individual lines or one pre-made box;
 *  without either, every line is included at its recommended option in
 *  the recommended mode. */
export function equipmentCost(
  system: SystemSpec,
  prices: Record<string, number>,
  selection?: BosSelection,
  mode: BosMode = 'individual',
): {
  partsCost: number;
  bosLines: BosLine[];
  premade: PremadeBox | null;
  bosMode: BosMode;
  bosCost: number;
  unpricedBosCount: number;
  total: number;
} {
  const partsCost = system.parts.reduce((sum, p) => {
    const price = prices[p.priceId];
    // Fail loudly: pricing a part at ₦0 would silently understate the
    // cost of the system, and the shortfall would only show up at the shop.
    if (price == null) {
      throw new Error(
        `Unknown priceId "${p.priceId}" in system "${system.id}" — no price on file, so its equipment cost cannot be trusted.`,
      );
    }
    return sum + price * p.qty;
  }, 0);
  const bos = bosTotalFor(
    mode,
    {
      kind: system.kind,
      panels: system.panels,
      batteryKwh: system.batteryKwh,
      batteryVoltageV: system.batteryVoltageV ?? null,
      inverterKw: system.inverterKw,
      continuousW: system.continuousW,
    },
    prices,
    selection,
  );
  const total = Math.round((partsCost + bos.cost) / 10000) * 10000;
  return {
    partsCost,
    bosLines: bos.lines,
    premade: bos.premade,
    bosMode: bos.mode,
    bosCost: bos.cost,
    unpricedBosCount: bos.unpricedCount,
    total,
  };
}

/** Grid cost for the load at a given tariff. */
export function gridCost(
  dailyKwh: number,
  pricePerKwh: number,
  rules: SizingRules = DEFAULT_RULES,
): { monthlyKwh: number; monthlyCost: number; annualCost: number } {
  const monthlyKwh = dailyKwh * rules.daysPerMonth;
  const monthlyCost = monthlyKwh * pricePerKwh;
  return { monthlyKwh, monthlyCost, annualCost: monthlyCost * 12 };
}
