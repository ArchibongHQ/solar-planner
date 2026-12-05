/**
 * Solar generators as a setup category (the user, 4 Dec 2026): a
 * first-class setup choice for a user who cannot afford a standard
 * built setup — not a backup, not a buffer, not an add-on. The user
 * picks a generator, then picks their loads, and the planner shows
 * what it CAN carry, what it WON'T power, and the items required to
 * set it up (panels, cables). As the loads grow, the planner shows
 * the standard built setup to graduate to.
 *
 * This is NOT the buffered-system idea (removed 4 Dec 2026): no
 * AC-coupled buffer, no buffer inverter. The generator stands alone
 * as the setup.
 */

import { lineKwh, smallestFitting, type LoadSummary, type SystemSpec } from './sizing';
import generatorsData from '../data/generators.json';

export interface GeneratorLevel {
  id: string;
  name: string;
  brand: string;
  capacityWh: number | null;
  capacityLabel: string | null;
  outputW: number | null;
  price: number | null;
  stock: string;
  bundleOnly: boolean;
  url: string | null;
  note: string;
  source?: string;
  /** Max solar input, W — only where the listing states it (Power
      Tank 1000: 1,200 W). Null = not stated; do not guess. */
  solarInputMaxW?: number | null;
  /** True when a solar cable is included in the box (Power Tank 1000). */
  cableIncluded?: boolean;
  /** Full spec block, where a deep dive verified it (Power Tank 1000). */
  specs?: Record<string, string>;
  /** Per-seller prices, where more than one seller was checked. */
  sources?: { source: string; price: number; stock: string; note?: string; url?: string }[];
}

export const GENERATORS = generatorsData.generators as unknown as GeneratorLevel[];

/** The Jinko Tiger Neo 650 W panel, from the price list. */
export const PANEL_WATTS = 650;

/** Depth of discharge for a generator's battery: the lithium depth
    of discharge (BATTERY_DOD.lithium in sizing.ts), like the built
    systems — the usable fraction is computed from that one shared
    definition, not a second hardcoded figure. */
export const GENERATOR_BAT_USE = 0.8;

/** Combined PV system loss (temperature, wiring, dust, inverter). */
export const GENERATOR_PV_LOSS = 0.75;

/** The assumed panel-to-generator cable run, metres — stated, not hidden. */
export const SETUP_CABLE_M = 10;

export interface GeneratorFit {
  /** The generator can carry the whole load (peak and energy). */
  fits: boolean;
  /** Items whose running watts alone exceed the generator's output —
      they can never run on this unit. */
  tooBig: { id: string; name: string; watts: number }[];
  /** Items that fit the output (running watts within it). */
  canCarry: { id: string; name: string; watts: number }[];
  /** The load's peak against the generator's continuous output. */
  peakW: number;
  outputW: number;
  /** Daily energy the generator can serve: usable battery + the
      solar recharge from the setup panels. */
  dailyBudgetKwh: number;
  dailyKwh: number;
  /** Shortfall when the load needs more energy than the budget. */
  energyShortfallKwh: number;
  /** The biggest energy users, for the “too energy-hungry” note. */
  biggestEnergyUsers: { id: string; name: string; kwh: number }[];
}

/**
 * How a load fits a generator. The peak is the load's own peak (the
 * schedule-adjusted peak when the schedule is on — the load summary
 * carries it). The energy budget is the usable battery plus what the
 * setup panels recharge in a day at the worst sun month.
 */
export function generatorFits(
  load: LoadSummary,
  generator: GeneratorLevel,
  sunHours: number,
  setupPanelsW: number,
): GeneratorFit {
  const outputW = generator.outputW ?? 0;
  const tooBig: GeneratorFit['tooBig'] = [];
  const canCarry: GeneratorFit['canCarry'] = [];
  for (const a of load.items) {
    const watts = a.watts * a.qty;
    if (watts > outputW) {
      tooBig.push({ id: a.id, name: a.name ?? a.id, watts });
    } else {
      canCarry.push({ id: a.id, name: a.name ?? a.id, watts });
    }
  }
  const batteryKwh = (generator.capacityWh ?? 0) / 1000;
  const solarKwh = (setupPanelsW * sunHours * GENERATOR_PV_LOSS) / 1000;
  const dailyBudgetKwh = batteryKwh * GENERATOR_BAT_USE + solarKwh;
  const energyShortfallKwh = Math.max(0, load.dailyKwh - dailyBudgetKwh);
  const biggestEnergyUsers = [...load.items]
    .map((a) => ({ id: a.id, name: a.name ?? a.id, kwh: lineKwh(a) }))
    .sort((x, y) => y.kwh - x.kwh)
    .slice(0, 3);
  const fits = tooBig.length === 0 && load.peakW <= outputW && energyShortfallKwh <= 0;
  return {
    fits,
    tooBig,
    canCarry,
    peakW: load.peakW,
    outputW,
    dailyBudgetKwh,
    dailyKwh: load.dailyKwh,
    energyShortfallKwh,
    biggestEnergyUsers,
  };
}

export interface SetupItem {
  name: string;
  qty: number;
  unit: string;
  cost: number | null;
  note: string;
}

/**
 * The items required to set a generator up, priced from the 4 Dec
 * 2026 price list. Panels are sized to the generator's stated solar
 * input max (Power Tank 1000: 1,200 W → 2 × 650 W panels, about 100 W
 * clipped in strong sun, same as the Tiny kit). A bundle (Cola 3600
 * Plus) already includes its 4 × Jinko 650 W panels — no panel line.
 * Where the listing does not state a solar input max, one panel is
 * priced and the note says so — the max must be confirmed before
 * buying more. The cable is a 10 m 6 mm² run at Fouani's per-metre
 * price, unless the box includes one (Power Tank 1000).
 */
export function generatorSetupItems(
  generator: GeneratorLevel,
  prices: Record<string, number>,
): { items: SetupItem[]; panelsW: number; total: number; unpricedCount: number } {
  const items: SetupItem[] = [];
  let panelsW = 0;
  const panelPrice = prices['jinko-650'];
  if (!generator.bundleOnly) {
    const panels = generator.solarInputMaxW != null ? Math.ceil(generator.solarInputMaxW / PANEL_WATTS) : 1;
    panelsW = panels * PANEL_WATTS;
    items.push({
      name: 'Jinko Tiger Neo 650 W solar panel',
      qty: panels,
      unit: 'panels',
      cost: panelPrice == null ? null : panelPrice * panels,
      note:
        generator.solarInputMaxW != null
          ? `${panelsW} W of panels on a ${generator.solarInputMaxW.toLocaleString()} W input — about ${(panelsW - generator.solarInputMaxW).toLocaleString()} W clipped in strong sun, same as the Tiny kit.`
          : 'Solar input max not stated in the listing — one panel to start; confirm the max before buying more.',
    });
  } else {
    panelsW = 4 * PANEL_WATTS;
    items.push({
      name: 'Jinko Tiger Neo 650 W solar panel',
      qty: 4,
      unit: 'panels',
      cost: 0,
      note: 'Included in the bundle price — 4 × Jinko 650 W panels come with the unit.',
    });
  }
  if (!generator.cableIncluded) {
    const cablePrice = prices['cable-6mm'];
    items.push({
      name: 'Solar cable 6 mm²',
      qty: SETUP_CABLE_M,
      unit: 'm',
      cost: cablePrice == null ? null : cablePrice * SETUP_CABLE_M,
      note: `${SETUP_CABLE_M} m run assumed — adjust for your roof. Fouani per-metre price.`,
    });
  }
  let total = 0;
  let unpricedCount = 0;
  for (const item of items) {
    if (item.cost == null) unpricedCount++;
    else total += item.cost;
  }
  return { items, panelsW, total, unpricedCount };
}

/**
 * The standard built setup the user graduates to: the smallest named
 * system that fits the load, or null when no named system does (the
 * right-sized build is the upgrade then).
 */
export function graduateTo(
  load: LoadSummary,
  systems: SystemSpec[],
  sunHours: number,
  nightShare: number,
): SystemSpec | null {
  const idx = smallestFitting(load, systems, sunHours, nightShare);
  return idx >= 0 ? systems[idx] : null;
}

/** The generator levels a user can pick, smallest to largest by capacity. */
export function pickableGenerators(): GeneratorLevel[] {
  return GENERATORS.filter(
    (g) => g.capacityWh != null && g.outputW != null && g.price != null,
  ).sort((a, b) => (a.capacityWh ?? 0) - (b.capacityWh ?? 0));
}
