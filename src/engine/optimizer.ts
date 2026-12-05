/**
 * Solar Planner by ArchibongHQ — optimizer and money engine.
 *
 * Pure functions only. The optimizer sizes the exact system a load needs
 * and snaps it to real purchasable parts (650 W panels, 5.12 kWh and
 * 10.24 kWh lithium batteries at 48 V, 6 / 8 kW inverters). The smallest
 * stocked 48 V hybrid is 6 kW: no 48 V 3.3 kW hybrid was found at either
 * store, and the 3.3 kW SRNE is a 24 V unit that must never be paired
 * with a 48 V battery. The money engine projects grid cost, savings,
 * payback and 10-year cost of ownership.
 */

import {
  batteryDodFraction,
  DEFAULT_RULES,
  DC_ONLY_MESSAGE,
  equipmentCost,
  inverterNeedKw,
  roundUp1,
  type BatteryClass,
  type EnergyNeed,
  type LoadSummary,
  type SizingRules,
  type SystemSpec,
} from './sizing';
import {
  batteryClassForSelection,
  DEFAULT_BRAND_SELECTION,
  installerBatteryParts,
  installerInverterPick,
  installerPanelPick,
  pickBattery,
  pickInverter,
  pickPanels,
  type BrandSelection,
  type PriceBasis,
} from './brands';
import { bosCost, bosTotalFor, recommendBosMode, type BosInput, type BosLine, type BosMode, type BosSelection, type PremadeBox } from './bos';

export interface PriceEntry {
  id: string;
  name: string;
  plain: string;
  price: number;
  /** Extra detail for the prices page; absent in optimizer-only maps. */
  note?: string;
  range?: string;
  source?: string;
  /** Source listing URL, when the store gave one. */
  url?: string;
  /** Stock status from the 4 Dec 2026 check; absent for services.
      'listing' means the listing was active but no stock count was
      shown (Konga/Jiji). */
  stock?: 'in' | 'out' | 'preorder' | 'unverified' | 'listing';
  /** Pricing unit, e.g. 'per metre' for cable sold by the metre. */
  unit?: string;
}

export type PriceMap = Record<string, PriceEntry>;

export interface BuildPart {
  priceId: string;
  name: string;
  qty: number;
  unitCost: number;
  cost: number;
}

export interface CustomBuild {
  variant: 'lean' | 'balanced' | 'comfort';
  label: string;
  autonomyDays: number;
  inverterKw: number;
  inverterName: string;
  batteryKwh: number;
  /** Battery class of this build (lithium by default; tubular when the tubular brand is picked). */
  batteryClass: BatteryClass;
  /** Price basis this build was priced on — one switch, never mixed. */
  basis: PriceBasis;
  pvKwp: number;
  panels: number;
  roofM2: number;
  parts: BuildPart[];
  partsCost: number;
  /** Itemised protection/cabling/earthing lines at recommended options. */
  bosLines: BosLine[];
  /** The pre-made protection box for this build, when one is on file. */
  premade: PremadeBox | null;
  /** The recommended protection mode for this build. */
  bosMode: BosMode;
  bosCost: number;
  /** Lines with no stocked price — counted, never charged. */
  unpricedBosCount: number;
  /** True when the total excludes unpriced items (an unpriced brand
      part, or unpriced protection lines) — the total is honest about
      what it does not cover. */
  excludesUnpriced: boolean;
  /** Names of the unpriced parts excluded from the total. */
  unpricedParts: string[];
  installCost: number;
  deliveryCost: number;
  vatCost: number;
  /** Equipment + install + delivery + VAT, rounded to the nearest ₦10,000. */
  totalCost: number;
  notes: string[];
}

const PANEL_W = 650;
const PANEL_M2 = 2.7;
const VAT_RATE = 0.075;
/** Usable continuous output is four-fifths of the inverter's nameplate rating. */
const INVERTER_CONTINUOUS_FRACTION = 0.8;

/**
 * Installation labour by inverter size (P10 tier lookup).
 *
 * The tier boundaries are the plan's inference, recorded honestly,
 * not asserted as derived: ₦200,000 was observed on every 1–3.5 kVA
 * scenario, ₦300,000 on the two 6 kVA scenarios, and ₦400,000 once,
 * on a page named 7.5 kVA that in fact specs an 8 kVA inverter. The
 * 3.5–7.5 kVA large band is CHOSEN, not observed — a 4.2 kVA build
 * is charged ₦300,000 here, ₦90,000 above its one observed ₦210,000
 * figure. There is no fallback to the old superseded figure: a
 * missing tier entry fails loudly instead of silently understating
 * the install cost.
 */
export function installCostForKva(inverterKva: number, prices: PriceMap): number {
  const tierId =
    inverterKva <= 3.5 ? 'install-small' : inverterKva <= 7.5 ? 'install-large' : 'install-xl';
  const entry = prices[tierId];
  if (!entry) {
    throw new Error(
      `Unknown install tier "${tierId}" for a ${inverterKva} kVA build — no install price on file, so its installed cost cannot be trusted.`,
    );
  }
  return entry.price;
}

/** Battery replacement year by class: tubular refreshes at year 4, lithium at year 9. */
export function batteryLifeYearsForClass(batteryClass: BatteryClass): number {
  return batteryClass === 'tubular' ? 4 : 9;
}

export interface OptimizeOptions {
  /**
   * Brand selection. ABSENT = the recommended defaults (Deye
   * inverter / Pylontech battery / Jinko panel — PLAN.md §3), so
   * every caller prices the same default build. PRESENT = each
   * field the caller sets replaces its default; a field left out
   * resolves to the recommended default. Named systems in
   * systems.json keep their fixed parts and never reprice by
   * brand — only these builds do.
   */
  brands?: BrandSelection;
  /**
   * Price basis: branded retail (default) or installer average.
   * One switch — the two bases are never mixed in one total.
   */
  basis?: PriceBasis;
  /**
   * Battery class. Defaults to the class implied by the selected
   * battery brand (tubular when the tubular brand is picked).
   */
  batteryClass?: BatteryClass;
}

function buildVariant(
  variant: 'lean' | 'balanced' | 'comfort',
  load: LoadSummary,
  need: EnergyNeed,
  prices: PriceMap,
  rules: SizingRules,
  options: OptimizeOptions = {},
): CustomBuild {
  if (load.dcOnly) return buildDcVariant(variant, load, need, prices, options);
  const labels = {
    lean: 'Lean — the cheapest fit',
    balanced: 'Balanced — recommended',
    comfort: 'Comfort — two cloudy days of cover',
  };
  const autonomyDays = variant === 'comfort' ? 2 : 1;
  const headroom = variant === 'lean' ? 1 : variant === 'balanced' ? 1.15 : 1.25;

  const basis = options.basis ?? 'retail';
  const batteryClass = options.batteryClass ?? batteryClassForSelection(options.brands);
  const usableFraction =
    batteryClass === 'tubular' ? batteryDodFraction('tubular') : rules.batUse;

  // Battery must hold the night's energy for `autonomyDays` nights.
  const batteryNeed = (need.nightKwh * autonomyDays) / usableFraction;

  const inverterNeed = load.peakW / 1000 / rules.invLoad;
  const inverterNeedWithMargin = inverterNeed * (variant === 'lean' ? 1 : 1.05);
  const unpricedParts: string[] = [];

  // Resolve the three parts: brand picks (or the installer-average
  // leg). An absent selection resolves to the recommended defaults,
  // so there is one default build, not two. An unpriced pick
  // contributes NOTHING to the total — the part is left out and the
  // build carries the flag.
  let inverterKw: number;
  let inverterName: string;
  let inverterPart: BuildPart | null = null;
  let batteryParts: BuildPart[] = [];
  let batteryKwh = 0;
  let panels = 0;
  let panelWatts = PANEL_W;
  let panelPart: BuildPart | null = null;

  if (basis === 'installer') {
    const inv = installerInverterPick(inverterNeedWithMargin, prices);
    if (inv) {
      inverterKw = inv.kw * inv.qty;
      inverterName = inv.name;
      inverterPart = {
        priceId: inv.priceId,
        name: inv.name,
        qty: inv.qty,
        unitCost: inv.unitCost,
        cost: inv.cost,
      };
    } else {
      inverterKw = roundUp1(inverterNeed);
      inverterName = 'Inverter (installer average — no price on file)';
      unpricedParts.push('inverter');
    }
    if (batteryClass === 'tubular') {
      batteryParts = pickBattery(batteryNeed * headroom, { battery: 'tubular' }, prices).map(
        (p) => ({ priceId: p.priceId, name: p.name, qty: p.qty, unitCost: p.unitCost, cost: p.cost }),
      );
    } else {
      batteryParts = installerBatteryParts(batteryNeed * headroom, prices).map((p) => ({
        priceId: p.priceId,
        name: p.name,
        qty: p.qty,
        unitCost: p.unitCost,
        cost: p.cost,
      }));
    }
    if (batteryParts.length === 0) unpricedParts.push('battery');
    // Per-kWh parts (tubular / installer-average) carry their kWh
    // as the quantity, so the quantity sum is the nameplate kWh.
    batteryKwh = batteryParts.reduce((s, p) => s + p.qty, 0);
    const panelPick = installerPanelPick(need.pvKwp * headroom, prices);
    if (panelPick) {
      panels = panelPick.count;
      panelWatts = panelPick.watts;
      panelPart = {
        priceId: panelPick.priceId,
        name: panelPick.name,
        qty: panelPick.count,
        unitCost: panelPick.unitCost,
        cost: panelPick.cost,
      };
    } else {
      panels = 0;
      unpricedParts.push('solar panels');
    }
  } else {
    // One default, not two (F1): an absent selection resolves to
    // the recommended defaults (Deye / Pylontech / Jinko), so the
    // no-arg build is the build the UI shows. The old legacy picks
    // (Growatt / Hisense / SRNE mix) are gone — they were a second
    // default with a different total for the same load.
    const brands = options.brands ?? DEFAULT_BRAND_SELECTION;
    const inv = pickInverter(inverterNeedWithMargin, brands, prices);
    if (inv) {
      inverterKw = inv.kw * inv.qty;
      inverterName = inv.name;
      inverterPart = {
        priceId: inv.priceId,
        name: inv.name,
        qty: inv.qty,
        unitCost: inv.unitCost,
        cost: inv.cost,
      };
    } else {
      inverterKw = roundUp1(inverterNeed);
      inverterName = `Inverter (${brands.inverter} — no verified price)`;
      unpricedParts.push('inverter');
    }
    const picked = pickBattery(batteryNeed * headroom, brands, prices);
    batteryParts = picked.map((p) => ({
      priceId: p.priceId,
      name: p.name,
      qty: p.qty,
      unitCost: p.unitCost,
      cost: p.cost,
    }));
    batteryKwh = picked.reduce((s, p) => s + p.kwh, 0);
    if (picked.length === 0) {
      unpricedParts.push('battery');
      batteryKwh = 0;
    }
    const panelPick = pickPanels(need.pvKwp * headroom, brands, prices);
    if (panelPick) {
      panels = panelPick.count;
      panelWatts = panelPick.watts;
      panelPart = {
        priceId: panelPick.priceId,
        name: panelPick.name,
        qty: panelPick.count,
        unitCost: panelPick.unitCost,
        cost: panelPick.cost,
      };
    } else {
      panels = 0;
      unpricedParts.push('solar panels');
    }
  }

  const pvKwp = panels > 0 ? roundUp1((panels * panelWatts) / 1000) : 0;

  const parts: BuildPart[] = [
    ...(inverterPart ? [inverterPart] : []),
    ...(panelPart ? [panelPart] : []),
    ...batteryParts,
  ];

  // Cost the parts, then price the protection in the recommended mode
  // (individual lines, or one pre-made box) — no percentage markup.
  // The protection sizing uses the intended sizes even when a part
  // is unpriced and therefore absent from the parts list.
  const partsCost = parts.reduce((s, p) => s + p.cost, 0);
  const priceNumbers: Record<string, number> = Object.fromEntries(
    Object.entries(prices).map(([k, v]) => [k, v.price]),
  );
  const bosInput: BosInput = {
    kind: 'built',
    panels:
      panels > 0
        ? panels
        : Math.max(1, Math.ceil((need.pvKwp * headroom * 1000) / panelWatts)),
    batteryKwh: batteryKwh > 0 ? batteryKwh : roundUp1(batteryNeed * headroom),
    batteryVoltageV: 48,
    inverterKw,
    continuousW: inverterKw * 1000 * INVERTER_CONTINUOUS_FRACTION,
  };
  const bos = bosTotalFor(recommendBosMode(bosInput, priceNumbers).mode, bosInput, priceNumbers);
  const installCost = installCostForKva(inverterKw, prices);
  const deliveryCost = prices['delivery']?.price ?? 50000;
  const vatCost = Math.round((partsCost + bos.cost) * VAT_RATE);
  const totalCost =
    Math.round((partsCost + bos.cost + installCost + deliveryCost + vatCost) / 10000) * 10000;

  const notes: string[] = [];
  if (variant === 'lean') {
    notes.push('Sized exactly to your load — no spare capacity for cloudy days.');
  }
  if (variant === 'balanced') {
    notes.push('15% headroom on battery and panels for dust, heat and cloudy spells.');
  }
  if (variant === 'comfort') {
    notes.push(`Battery holds ${autonomyDays} nights of power, so two cloudy days in a row are covered.`);
    notes.push('Panels are oversized so the battery can recharge even on a dull day.');
  }
  if (batteryKwh > 0) {
    // The usable copy states this build's own fraction — it is
    // computed, never a hardcoded figure.
    notes.push(
      `${roundUp1(batteryKwh)} kWh of ${batteryClass} battery — about ${roundUp1(batteryKwh * usableFraction)} kWh usable at ${Math.round(usableFraction * 100)}% depth of discharge.`,
    );
  }
  if (unpricedParts.length > 0) {
    notes.push(`Excludes unpriced items: ${unpricedParts.join(', ')}.`);
  }

  return {
    variant,
    label: labels[variant],
    autonomyDays,
    inverterKw,
    inverterName,
    batteryKwh: roundUp1(batteryKwh),
    batteryClass,
    basis,
    pvKwp,
    panels,
    roofM2: Math.round(panels * PANEL_M2 * 10) / 10,
    parts,
    partsCost,
    bosLines: bos.lines,
    premade: bos.premade,
    bosMode: bos.mode,
    bosCost: bos.cost,
    unpricedBosCount: bos.unpricedCount,
    excludesUnpriced: unpricedParts.length > 0 || bos.unpricedCount > 0,
    unpricedParts,
    installCost,
    deliveryCost,
    vatCost,
    totalCost,
    notes,
  };
}

/**
 * A DC-pump-only load (E4): panels + controller only, inverter
 * 0 kW, no battery. Panels follow the pump rule — 1.3 W of panel
 * per W of pump on Lean, 1.4 on Balanced, 1.5 on Comfort — floored
 * by the sizing need. The Money-tab cost is panels + controller +
 * install, with no inverter line: the parts list contains no
 * inverter part at all.
 */
function buildDcVariant(
  variant: 'lean' | 'balanced' | 'comfort',
  load: LoadSummary,
  need: EnergyNeed,
  prices: PriceMap,
  options: OptimizeOptions = {},
): CustomBuild {
  const labels = {
    lean: 'Lean — the cheapest fit',
    balanced: 'Balanced — recommended',
    comfort: 'Comfort — two cloudy days of cover',
  };
  const basis = options.basis ?? 'retail';
  const panelFactor = variant === 'lean' ? 1.3 : variant === 'balanced' ? 1.4 : 1.5;
  const unpricedParts: string[] = [];

  let panelWatts = PANEL_W;
  let panelPick: { priceId: string; name: string; unitCost: number } | null = null;
  if (basis === 'installer') {
    const pick = installerPanelPick(need.pvKwp, prices);
    if (pick) {
      panelWatts = pick.watts;
      panelPick = { priceId: pick.priceId, name: pick.name, unitCost: pick.unitCost };
    } else {
      unpricedParts.push('solar panels');
    }
  } else {
    // One default (F1): an absent selection is the recommended
    // defaults, so the no-arg DC build uses Jinko panels too.
    const pick = pickPanels(need.pvKwp, options.brands ?? DEFAULT_BRAND_SELECTION, prices);
    if (pick) {
      panelWatts = pick.watts;
      panelPick = { priceId: pick.priceId, name: pick.name, unitCost: pick.unitCost };
    } else {
      unpricedParts.push('solar panels');
    }
  }
  const panels = Math.max(
    1,
    Math.ceil((need.pvKwp * 1000) / panelWatts),
    Math.ceil((load.peakW * panelFactor) / panelWatts),
  );
  const pvKwp = roundUp1((panels * panelWatts) / 1000);

  const parts: BuildPart[] = [];
  if (panelPick) {
    parts.push({
      priceId: panelPick.priceId,
      name: panelPick.name,
      qty: panels,
      unitCost: panelPick.unitCost,
      cost: panels * panelPick.unitCost,
    });
  }
  const controller = prices['mppt-80a'];
  if (controller) {
    parts.push({
      priceId: 'mppt-80a',
      name: controller.name,
      qty: 1,
      unitCost: controller.price,
      cost: controller.price,
    });
  } else {
    unpricedParts.push('charge controller');
  }

  const partsCost = parts.reduce((s, p) => s + p.cost, 0);
  // No inverter, so the small install tier applies.
  const installCost = installCostForKva(0, prices);
  const deliveryCost = prices['delivery']?.price ?? 50000;
  const vatCost = Math.round(partsCost * VAT_RATE);
  const totalCost =
    Math.round((partsCost + installCost + deliveryCost + vatCost) / 10000) * 10000;

  const notes: string[] = [
    DC_ONLY_MESSAGE,
    `Panels sized at ${panelFactor} W per W of pump, so the pump runs on direct sun.`,
    'No battery: the pump runs only while the sun shines, so there is nothing to store for the night.',
  ];
  if (unpricedParts.length > 0) {
    notes.push(`Excludes unpriced items: ${unpricedParts.join(', ')}.`);
  }

  return {
    variant,
    label: labels[variant],
    autonomyDays: 0,
    inverterKw: 0,
    inverterName: 'None — DC pump runs straight from panels',
    batteryKwh: 0,
    batteryClass: 'lithium',
    basis,
    pvKwp,
    panels,
    roofM2: Math.round(panels * PANEL_M2 * 10) / 10,
    parts,
    partsCost,
    bosLines: [],
    premade: null,
    bosMode: 'individual',
    bosCost: 0,
    unpricedBosCount: 0,
    excludesUnpriced: unpricedParts.length > 0,
    unpricedParts,
    installCost,
    deliveryCost,
    vatCost,
    totalCost,
    notes,
  };
}

/** The protection input for a custom build — its panels, battery and inverter. */
export function buildBosInput(build: CustomBuild): BosInput {
  return {
    kind: 'built',
    panels: build.panels,
    batteryKwh: build.batteryKwh,
    batteryVoltageV: 48,
    inverterKw: build.inverterKw,
    continuousW: build.inverterKw * 1000 * INVERTER_CONTINUOUS_FRACTION,
  };
}

/** All three optimizer variants for a load. */
export function optimizeBuilds(
  load: LoadSummary,
  need: EnergyNeed,
  prices: PriceMap,
  rules: SizingRules = DEFAULT_RULES,
  options: OptimizeOptions = {},
): CustomBuild[] {
  if (load.dailyKwh <= 0) return [];
  // Two 8 kW inverters in parallel are the biggest right-sized build.
  // A load needing more inverter than that is out of scope — returning
  // a build anyway would present an under-covering system as a fit.
  // A DC-only load needs no inverter at all, so the cap does not apply.
  if (!load.dcOnly && inverterNeedKw(load.peakW, rules) > 16) return [];
  return (['lean', 'balanced', 'comfort'] as const).map((v) =>
    buildVariant(v, load, need, prices, rules, options),
  );
}

// ---------------------------------------------------------------------------
// Installed cost of a named system
// ---------------------------------------------------------------------------

export interface InstalledCost {
  equipment: number;
  partsCost: number;
  bosCost: number;
  bosMode: BosMode;
  premade: PremadeBox | null;
  unpricedBosCount: number;
  install: number;
  delivery: number;
  vat: number;
  total: number;
}

/**
 * Full cost of a named system: equipment (parts + itemised
 * protection/cabling/earthing) plus installation, delivery and VAT.
 * Kits are plug-in: no installer, a smaller delivery charge, and no
 * VAT on top of the shelf price. A BoS selection may exclude lines or
 * pick alternatives, and the protection mode may be the individual
 * lines or one pre-made box; without either, every line is included
 * as recommended in the recommended mode.
 */
export function installedCost(
  system: SystemSpec,
  prices: PriceMap,
  selection?: BosSelection,
  mode: BosMode = 'individual',
): InstalledCost {
  const priceNumbers: Record<string, number> = Object.fromEntries(
    Object.entries(prices).map(([k, v]) => [k, v.price]),
  );
  const {
    partsCost,
    bosCost,
    bosMode,
    premade,
    unpricedBosCount,
    total: equipment,
  } = equipmentCost(system, priceNumbers, selection, mode);
  const isKit = system.kind === 'kit';
  const install = isKit ? 0 : installCostForKva(system.inverterKw, prices);
  const delivery = isKit ? 25000 : (prices['delivery']?.price ?? 50000);
  const vat = isKit ? 0 : Math.round((partsCost + bosCost) * VAT_RATE);
  const total = Math.round((equipment + install + delivery + vat) / 10000) * 10000;
  return { equipment, partsCost, bosCost, bosMode, premade, unpricedBosCount, install, delivery, vat, total };
}

/**
 * Re-price a custom build when the user changes its protection
 * selection or mode. Parts, install and delivery are unchanged;
 * the protection cost and the VAT on it move with the choice.
 */
export function buildCostWithBos(
  build: CustomBuild,
  selection: BosSelection,
  mode: BosMode = 'individual',
): { total: number; bosCost: number; unpricedBosCount: number; vat: number } {
  const bos =
    mode === 'premade'
      ? (() => {
          const option =
            build.premade?.options.find(
              (o) => o.id === (selection['premade-box']?.optionId ?? build.premade?.defaultOptionId),
            ) ?? build.premade?.options[0];
          return { cost: option?.cost ?? 0, unpricedCount: option?.cost == null ? 1 : 0 };
        })()
      : bosCost(build.bosLines, selection);
  const vat = Math.round((build.partsCost + bos.cost) * VAT_RATE);
  const total =
    Math.round(
      (build.partsCost + bos.cost + build.installCost + build.deliveryCost + vat) / 10000,
    ) * 10000;
  return { total, bosCost: bos.cost, unpricedBosCount: bos.unpricedCount, vat };
}

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------

export interface MoneyYear {
  year: number;
  gridCost: number;
  solarCost: number;
  cumulativeGrid: number;
  cumulativeSolar: number;
}

export interface MoneyProjection {
  monthlyKwh: number;
  gridMonthly: number;
  gridAnnual: number;
  /** Share of the bill solar covers (default 95% — a little grid stays). */
  solarCoverage: number;
  solarMonthlySaving: number;
  solarAnnualSaving: number;
  paybackYears: number | null;
  batteryReplacementYear: number;
  batteryReplacementCost: number;
  tenYearGridCost: number;
  tenYearSolarCost: number;
  tenYearSaving: number;
  yearly: MoneyYear[];
}

export interface MoneyOptions {
  solarCoverage?: number;
  /** Yearly tariff rise, as a fraction (0.10 = 10%). */
  tariffEscalation?: number;
  /** Yearly panel output loss, as a fraction (0.005 = 0.5%). */
  degradation?: number;
  years?: number;
  batteryLifeYears?: number;
  /**
   * Battery class of the build being projected. Sets the default
   * replacement year when batteryLifeYears is not given explicitly:
   * tubular refreshes at year 4, lithium at year 9.
   */
  batteryClass?: BatteryClass;
}

export function moneyProjection(
  dailyKwh: number,
  pricePerKwh: number,
  installedCost: number,
  batteryCost: number,
  opts: MoneyOptions = {},
): MoneyProjection {
  const {
    solarCoverage = 0.95,
    tariffEscalation = 0.1,
    degradation = 0.005,
    years = 10,
    batteryLifeYears = batteryLifeYearsForClass(opts.batteryClass ?? 'lithium'),
  } = opts;

  const monthlyKwh = dailyKwh * DEFAULT_RULES.daysPerMonth;
  const gridMonthly = monthlyKwh * pricePerKwh;
  const gridAnnual = gridMonthly * 12;
  const solarAnnualSaving = gridAnnual * solarCoverage;

  const paybackYears =
    solarAnnualSaving > 0 ? installedCost / solarAnnualSaving : null;

  const yearly: MoneyYear[] = [];
  let cumulativeGrid = 0;
  let cumulativeSolar = installedCost;
  for (let year = 1; year <= years; year++) {
    const gridCost = gridAnnual * Math.pow(1 + tariffEscalation, year - 1);
    const outputFactor = Math.pow(1 - degradation, year - 1);
    const solarCost =
      gridAnnual * (1 - solarCoverage * outputFactor) +
      (year === batteryLifeYears ? batteryCost : 0);
    cumulativeGrid += gridCost;
    cumulativeSolar += solarCost;
    yearly.push({
      year,
      gridCost: Math.round(gridCost),
      solarCost: Math.round(solarCost),
      cumulativeGrid: Math.round(cumulativeGrid),
      cumulativeSolar: Math.round(cumulativeSolar),
    });
  }

  return {
    monthlyKwh,
    gridMonthly,
    gridAnnual,
    solarCoverage,
    solarMonthlySaving: gridMonthly * solarCoverage,
    solarAnnualSaving,
    paybackYears,
    batteryReplacementYear: batteryLifeYears,
    batteryReplacementCost: batteryCost,
    tenYearGridCost: Math.round(cumulativeGrid),
    tenYearSolarCost: Math.round(cumulativeSolar),
    tenYearSaving: Math.round(cumulativeGrid - cumulativeSolar),
    yearly,
  };
}
