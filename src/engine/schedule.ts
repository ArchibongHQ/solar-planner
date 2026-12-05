/**
 * Sequential / sparing use: heavy appliances run one after the other
 * instead of all at once, on an ordered day schedule.
 *
 * The guide (§08) says when each heavy item should run and which pairs
 * must never stack (AC + microwave, AC + jug, AC + air fryer,
 * washing machine + AC — any two exceed the 2,200 W ceiling). The
 * schedule is how those rules combine: ordered steps, each step
 * switches off before the next starts, and the day hands over between
 * dayparts (AC in peak sun, then the standing fan for evening/night).
 *
 * Correction (the user, 4 Dec 2026): there is NO “eco at night for the
 * AC” — the AC runs daytime / peak sun only, then switches OFF; the
 * standing fan covers evening and night. The AC therefore offers only
 * solar-hours and daytime as WHEN options, and the guide’s eco-night
 * AC rule is superseded by the schedule.
 */

import { lineKwh, type ApplianceSelection, type LoadSummary } from './sizing';
import appliancesData from '../data/appliances.json';

/** Group by appliance id, from the data file. */
const GROUP_OF: Record<string, string> = Object.fromEntries(
  (appliancesData.appliances as { id: string; group: string }[]).map((a) => [a.id, a.group]),
);

/** When a heavy item runs. */
export type WhenChoice = 'solar' | 'day' | 'anytime' | 'night-eco';

/** The time window a schedule step runs in. */
export type ScheduleWindow = 'solar' | 'evening' | 'night';

/** One step of the day schedule: one appliance, or a compatible pair. */
export interface ScheduleStep {
  /** Stable id (e.g. `step-1`), for reordering. */
  id: string;
  /** Library appliance ids in this step (1, or 2 for a compatible pair). */
  items: string[];
  window: ScheduleWindow;
}

export interface Schedule {
  enabled: boolean;
  steps: ScheduleStep[];
}

/** Remove an item from every step of a schedule; a step that loses
    its last item disappears, and the survivors are renumbered. */
export function removeItemFromSchedule(schedule: Schedule, id: string): Schedule {
  const steps = schedule.steps
    .map((step) => ({ ...step, items: step.items.filter((x) => x !== id) }))
    .filter((step) => step.items.length > 0)
    .map((step, i) => ({ ...step, id: `step-${i + 1}` }));
  return { ...schedule, steps };
}

/** The three groups the sequential options apply to. */
export const SCHEDULABLE_GROUPS = ['Kitchen', 'Heavy loads', 'Cooling'];

/** Night share of a step's energy by window: solar 0, evening half, night all. */
export const WINDOW_NIGHT: Record<ScheduleWindow, number> = {
  solar: 0,
  evening: 0.5,
  night: 1,
};

export const WINDOW_LABELS: Record<ScheduleWindow, string> = {
  solar: 'Solar hours (11am–3pm)',
  evening: 'Evening',
  night: 'Night',
};

export const WHEN_LABELS: Record<WhenChoice, string> = {
  solar: 'Solar hours only (11am–3pm)',
  day: 'Daytime',
  anytime: 'Anytime',
  'night-eco': 'Night eco',
};

/** Night share of an item's energy by its WHEN choice. `null` = the
    household's global night share (the item follows the house). */
export function whenNight(when: WhenChoice, globalNightShare: number): number {
  switch (when) {
    case 'solar':
      return 0;
    case 'day':
      return 0;
    case 'anytime':
      return globalNightShare;
    case 'night-eco':
      return 1;
  }
}

/**
 * The guide's recommended WHEN for each schedulable item, with the
 * one-line reason. Items without a guide rule default to 'anytime'
 * (no restriction claimed). Fridge and freezer are fixed kWh/day and
 * always on — they have no WHEN and are never scheduled.
 */
export const DEFAULT_WHEN: Record<string, WhenChoice> = {
  micro: 'solar',
  kettle: 'solar',
  airfryer: 'solar',
  'wash-top': 'solar',
  iron: 'day',
  heater: 'day',
  pump: 'day',
  borehole: 'day',
  ac1: 'solar',
  ac15: 'solar',
  ac2: 'solar',
  ev: 'day',
  // Lagos family-home pass (4 Dec 2026): the big new cooking loads run
  // in solar hours like the other heating loads; the short daytime
  // loads run in the day; the non-inverter ACs run in solar hours
  // like their inverter siblings (no night eco for any AC).
  ricecooker: 'solar',
  pressurecooker: 'solar',
  hotplate: 'solar',
  fufu: 'solar',
  steamiron: 'day',
  vacuum: 'day',
  ac1nv: 'solar',
  ac15nv: 'solar',
  ac2nv: 'solar',
};

export const WHEN_REASON: Record<string, string> = {
  micro: 'Solar hours only, never at night — a microwave draws 1,200 W and the battery is for the night.',
  kettle: 'Solar hours only, never at night — a kettle is the heaviest short load in the house.',
  airfryer: 'Solar hours only, never at night — an air fryer draws 1,400 W.',
  'wash-top': '11am–2pm only, when the sun is strongest — never stack it with the AC.',
  iron: 'Short daytime bursts — iron, then switch it off.',
  heater: 'Short daytime bursts — a water heater is a heavy load, never at night.',
  pump: 'Short daytime bursts — pump, then switch it off.',
  borehole: 'Short daytime bursts — pump, then switch it off.',
  ac1: 'Daytime / peak sun only, then it switches off — the standing fan covers evening and night.',
  ac15: 'Daytime / peak sun only, then it switches off — the standing fan covers evening and night.',
  ac2: 'Daytime / peak sun only, then it switches off — the standing fan covers evening and night.',
  ev: 'Charge in the daytime, when the sun is strongest.',
  cooker: 'Runs at meal times — pair it with the blender, never with the AC.',
  blend: 'A short load — pair it with the induction burner, never with the AC.',
  oven: 'Runs at meal times; a 2,500 W load, so never with the AC.',
  dispenser: 'Runs through the day as water is used.',
  gate: 'Runs when the gate opens — a short motor load, not a scheduled one.',
  // Lagos family-home pass (4 Dec 2026): reasons for the new items.
  ricecooker: 'Solar hours only — a 700 W cooking load, best run while the sun is up.',
  toaster: 'A short morning load — 800 W for a few minutes, any time is fine.',
  sandwich: 'A short load — 750 W for a few minutes.',
  pressurecooker: 'Solar hours only — a 1,000 W heating load, never at night.',
  foodproc: 'A short motor load — a few minutes at a time.',
  juicer: 'A short motor load — a few minutes at a time.',
  hotplate: 'Solar hours only — a 1,000 W heating load, never at night.',
  grinder: 'A short motor load — a few minutes at a time.',
  coffee: 'A short morning load — 900 W for a few minutes.',
  slowcooker: 'Only 250 W, so it can run any time — it cooks slowly over hours.',
  fufu: 'Solar hours only — a 1,000 W heating load, never at night.',
  standmixer: 'A short motor load — a few minutes at a time.',
  steamiron: 'Short daytime bursts — iron, then switch it off. At 2,000 W run it on its own, never stacked with another heavy item.',
  vacuum: 'Short daytime bursts — vacuum, then switch it off.',
  ac1nv: 'Daytime / peak sun only, then it switches off — the standing fan covers evening and night. Fixed-speed compressors start hard, so never stack with a heavy item.',
  ac15nv: 'Daytime / peak sun only, then it switches off — the standing fan covers evening and night. Fixed-speed compressors start hard, so never stack with a heavy item.',
  ac2nv: 'Daytime / peak sun only, then it switches off — the standing fan covers evening and night. Fixed-speed compressors start hard, so never stack with a heavy item.',
  aircooler: 'Only 150 W — runs like a fan, any time.',
};

/**
 * The WHEN options an item may choose. Air conditioners offer only
 * solar hours and daytime (the user, 4 Dec 2026: no night eco for the
 * AC) — inverter and fixed-speed alike. Everything else offers all four.
 */
const AC_IDS = ['ac1', 'ac15', 'ac2', 'ac1nv', 'ac15nv', 'ac2nv'];
export function whenOptionsFor(applianceId: string): WhenChoice[] {
  if (AC_IDS.includes(applianceId)) {
    return ['solar', 'day'];
  }
  return ['solar', 'day', 'anytime', 'night-eco'];
}

/**
 * The windows a schedule step may run in for one item, from the
 * guide's default WHEN for that item — NOT the user's WHEN override.
 * The override governs unscheduled items' night share; the step
 * window governs scheduled items. Only the hard rules bind the
 * window, so a state the UI itself can build (preset, then a WHEN
 * override in the picker) always survives a share link.
 *
 * - Air conditioners: solar hours only (the user, 4 Dec 2026: no night
 *   eco for the AC — daytime / peak sun only, then it switches OFF).
 * - A solar-only item never takes a night step; a daytime item may
 *   run into the evening shoulder; an anytime item may take any
 *   window. A night-eco item runs evening or night.
 */
export function allowedWindowsFor(id: string): ScheduleWindow[] {
  if (AC_IDS.includes(id)) return ['solar'];
  const when = DEFAULT_WHEN[id] ?? 'anytime';
  switch (when) {
    case 'solar':
      return ['solar'];
    case 'day':
      return ['solar', 'evening'];
    case 'anytime':
      return ['solar', 'evening', 'night'];
    case 'night-eco':
      return ['evening', 'night'];
  }
}

/** True when every item in the step may run in the step's window. */
export function stepWindowAllowed(step: Pick<ScheduleStep, 'items' | 'window'>): boolean {
  return step.items.every((id) => allowedWindowsFor(id).includes(step.window));
}

/**
 * Items that must run alone — the guide forbids stacking them with
 * another heavy item. The value is the one-line reason shown under
 * the item. A pair step may never contain two of these, and may never
 * contain a forbidden pair.
 */
export const RUN_ALONE: Record<string, string> = {
  micro: 'Run alone — never stack with the AC (microwave + AC = 2,200 W at the absolute limit, zero headroom).',
  kettle: 'Run alone — never stack with the AC (kettle + AC exceeds the 2,200 W ceiling).',
  airfryer: 'Run alone — never stack with the AC (air fryer + AC exceeds the 2,200 W ceiling).',
  'wash-top': 'Run alone — never stack with the AC (washing machine + AC exceeds the 2,200 W ceiling).',
  ac1: 'Run alone — never stack with a heavy item (AC + microwave / jug / air fryer / washing machine).',
  ac15: 'Run alone — never stack with a heavy item (AC + microwave / jug / air fryer / washing machine).',
  ac2: 'Run alone — never stack with a heavy item (AC + microwave / jug / air fryer / washing machine).',
  // Non-inverter ACs (Lagos pass, 4 Dec 2026): same rule as the
  // inverter ACs — they are air conditioners, and the guide's
  // stacking ban applies to them exactly the same way.
  ac1nv: 'Run alone — never stack with a heavy item (AC + microwave / jug / air fryer / washing machine).',
  ac15nv: 'Run alone — never stack with a heavy item (AC + microwave / jug / air fryer / washing machine).',
  ac2nv: 'Run alone — never stack with a heavy item (AC + microwave / jug / air fryer / washing machine).',
  // Steam iron (Lagos pass): at 2,000 W no other heavy item can share
  // a step without breaking the 2,200 W ceiling — even the smallest,
  // a 250 W slow cooker, takes it to 2,250 W. So it runs alone.
  steamiron: 'Run alone — never stack with another heavy item (steam iron + microwave = 3,200 W, past the 2,200 W ceiling).',
};

/** True when the two items may share one step (a compatible pair). */
export function canPair(a: string, b: string): boolean {
  if (a === b) return false;
  if (RUN_ALONE[a] != null || RUN_ALONE[b] != null) return false;
  return true;
}

/**
 * the user's recommended preset sequence (4 Dec 2026): iron → switch
 * OFF → pump water → switch OFF → washing machine → switch OFF →
 * induction burner + blender together → switch OFF → AC 8 h during
 * peak sun → switch AC OFF → standing fan from evening through night.
 * Durations are the library defaults, except the AC (8 h, as the user
 * specified) and the standing fan (12 h, evening through night).
 */
export const PRESET_STEPS: ScheduleStep[] = [
  { id: 'step-1', items: ['iron'], window: 'solar' },
  { id: 'step-2', items: ['pump'], window: 'solar' },
  { id: 'step-3', items: ['wash-top'], window: 'solar' },
  { id: 'step-4', items: ['cooker', 'blend'], window: 'solar' },
  { id: 'step-5', items: ['ac15'], window: 'solar' },
  { id: 'step-6', items: ['standfan'], window: 'night' },
];

/** The preset's durations, overriding the library defaults where the user specified. */
export const PRESET_HOURS: Record<string, number> = {
  ac15: 8,
  standfan: 12,
};

/** The preset schedule, as a Schedule value. */
export function presetSchedule(): Schedule {
  return { enabled: true, steps: PRESET_STEPS.map((s) => ({ ...s, items: [...s.items] })) };
}

/** The appliance ids the preset needs switched on (with preset hours). */
export function presetItems(): { id: string; hours: number }[] {
  const seen = new Map<string, number>();
  for (const step of PRESET_STEPS) {
    for (const id of step.items) {
      if (!seen.has(id)) seen.set(id, PRESET_HOURS[id] ?? 0);
    }
  }
  return [...seen.entries()].map(([id, hours]) => ({ id, hours }));
}

// ---------------------------------------------------------------------------
// Engine: what the schedule does to the numbers
// ---------------------------------------------------------------------------

/** Map from appliance id to its selection, for the items in the load. */
function byId(items: ApplianceSelection[]): Map<string, ApplianceSelection> {
  return new Map(items.map((a) => [a.id, a]));
}

/**
 * The running watts of one step: the sum of its items' running watts
 * (a pair step runs both at once). Surge is handled separately, at
 * the load level, by the largest single motor start-up extra.
 */
export function stepWatts(step: ScheduleStep, items: ApplianceSelection[]): number {
  const map = byId(items);
  let w = 0;
  for (const id of step.items) {
    const a = map.get(id);
    if (a) w += a.watts * a.qty;
  }
  return w;
}

/** Wall-clock hours one step takes: the longest member's hours. */
export function stepHours(step: ScheduleStep, items: ApplianceSelection[]): number {
  const map = byId(items);
  let h = 0;
  for (const id of step.items) {
    const a = map.get(id);
    if (a && a.hoursPerDay != null) h = Math.max(h, a.hoursPerDay);
  }
  return h;
}

/**
 * The sequential peak: the baseline (every item NOT in the schedule,
 * summed as usual) plus the LARGEST single step's running watts —
 * never the sum across steps, because only one step runs at a time.
 * Items in the schedule that are switched off contribute nothing.
 */
export function sequentialPeakW(
  items: ApplianceSelection[],
  schedule: Schedule,
): number {
  const on = items.filter((a) => a.qty > 0);
  if (!schedule.enabled || schedule.steps.length === 0) {
    return on.reduce((s, a) => s + a.watts * a.qty, 0);
  }
  const scheduled = new Set(schedule.steps.flatMap((s) => s.items));
  let baseline = 0;
  for (const a of on) {
    if (!scheduled.has(a.id)) baseline += a.watts * a.qty;
  }
  let largestStep = 0;
  for (const step of schedule.steps) {
    largestStep = Math.max(largestStep, stepWatts(step, on));
  }
  return baseline + largestStep;
}

/** Total wall-clock hours to run every step, one after the other. */
export function scheduleHours(items: ApplianceSelection[], schedule: Schedule): number {
  if (!schedule.enabled) return 0;
  return schedule.steps.reduce((s, step) => s + stepHours(step, items), 0);
}

/**
 * Night energy of the load, kWh. Scheduled items count by their
 * step's window (solar 0, evening half, night all). Unscheduled
 * schedulable items count by their WHEN choice. Everything else
 * (fixed kWh/day, everyday and work loads) counts by the household's
 * global night share.
 */
export function scheduleNightKwh(
  items: ApplianceSelection[],
  schedule: Schedule,
  whenMap: Record<string, WhenChoice>,
  globalNightShare: number,
): number {
  const on = items.filter((a) => a.qty > 0);
  const stepWindow = new Map<string, ScheduleWindow>();
  if (schedule.enabled) {
    for (const step of schedule.steps) {
      for (const id of step.items) stepWindow.set(id, step.window);
    }
  }
  let night = 0;
  for (const a of on) {
    const kwh = lineKwh(a);
    const window = stepWindow.get(a.id);
    if (window != null) {
      night += kwh * WINDOW_NIGHT[window];
    } else if (SCHEDULABLE_GROUPS.includes(groupOf(a.id)) && a.kwhPerDay == null) {
      const when = whenMap[a.id] ?? DEFAULT_WHEN[a.id] ?? 'anytime';
      night += kwh * whenNight(when, globalNightShare);
    } else {
      night += kwh * globalNightShare;
    }
  }
  return night;
}

/**
 * The group an appliance id belongs to. The engine needs it to know
 * which items the WHEN choices apply to; the picker uses the same
 * grouping from the data file.
 */
function groupOf(id: string): string {
  return GROUP_OF[id] ?? '';
}

/**
 * Apply the schedule to a load summary: peak becomes the sequential
 * peak, surge keeps the largest single motor start-up extra, and
 * nightKwh is the schedule-aware night energy. Returns a new summary;
 * the input is unchanged. With the schedule off, the summary is
 * returned as-is.
 */
export function applySchedule(
  load: LoadSummary,
  schedule: Schedule,
  whenMap: Record<string, WhenChoice>,
  globalNightShare: number,
): LoadSummary {
  const hasSchedule = schedule.enabled && schedule.steps.length > 0;
  const nightKwh = scheduleNightKwh(load.items, schedule, whenMap, globalNightShare);
  if (!hasSchedule) {
    // The WHEN choices still change the night energy even without a
    // schedule — a solar-only microwave uses no battery at night.
    const defaultNight = load.dailyKwh * globalNightShare;
    if (Math.abs(nightKwh - defaultNight) < 1e-9) return load;
    return { ...load, nightKwh };
  }
  const peak = sequentialPeakW(load.items, schedule);
  return {
    ...load,
    peakW: peak,
    surgeW: peak + load.extraSurgeW,
    nightKwh,
    sequentialPeakW: peak,
  };
}
