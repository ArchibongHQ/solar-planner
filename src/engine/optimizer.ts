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
  DEFAULT_RULES,
  equipmentCost,
  inverterNeedKw,
  roundUp1,
  type EnergyNeed,
  type LoadSummary,
  type SizingRules,
  type SystemSpec,
} from './sizing';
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
/** Usable continuous output is 80% of the inverter's nameplate rating. */
const INVERTER_CONTINUOUS_FRACTION = 0.8;

interface InverterOption {
  priceId: string;
  kw: number;
}

/** Smallest stocked 48 V inverter that covers the need. There is no
 *  48 V 3.3 kW hybrid at either store — the 3.3 kW SRNE is a 24 V unit,
 *  so it must never appear in a 48 V build. */
function pickInverter(needKw: number): InverterOption {
  const options: InverterOption[] = [
    { priceId: 'growatt-6k', kw: 6 },
    { priceId: 'deye-8k', kw: 8 },
  ];
  for (const opt of options) {
    if (opt.kw >= needKw) return opt;
  }
  // Above 8 kW, two 8 kW inverters in parallel.
  return { priceId: 'deye-8k', kw: 8 };
}

/**
 * Cheapest mix of 5.12 kWh and 10.24 kWh 48 V batteries that covers the
 * need. Tries every count of the big pack and fills the rest with small
 * packs. Both packs are 51.2 V — a 48 V build must never mix in a 24 V
 * pack, so the old 25.6 V FIRMAN is not an option here.
 */
function pickBatteries(needKwh: number, prices: PriceMap): BuildPart[] {
  const small = prices['hisense-5k'];
  const big = prices['srne-10k'];
  if (!small || !big) return [];
  const smallKwh = 5.12;
  const bigKwh = 10.24;
  let best: { parts: BuildPart[]; cost: number } | null = null;
  const maxBig = Math.ceil(needKwh / bigKwh);
  for (let nBig = 0; nBig <= maxBig; nBig++) {
    const remaining = needKwh - nBig * bigKwh;
    const nSmall = remaining > 0 ? Math.ceil(remaining / smallKwh) : 0;
    const parts: BuildPart[] = [];
    if (nBig > 0) {
      parts.push({
        priceId: 'srne-10k',
        name: big.name,
        qty: nBig,
        unitCost: big.price,
        cost: nBig * big.price,
      });
    }
    if (nSmall > 0) {
      parts.push({
        priceId: 'hisense-5k',
        name: small.name,
        qty: nSmall,
        unitCost: small.price,
        cost: nSmall * small.price,
      });
    }
    const cost = parts.reduce((s, p) => s + p.cost, 0);
    if (!best || cost < best.cost) best = { parts, cost };
  }
  return best?.parts ?? [];
}

function buildVariant(
  variant: 'lean' | 'balanced' | 'comfort',
  load: LoadSummary,
  need: EnergyNeed,
  prices: PriceMap,
  rules: SizingRules,
): CustomBuild {
  const labels = {
    lean: 'Lean — the cheapest fit',
    balanced: 'Balanced — recommended',
    comfort: 'Comfort — two cloudy days of cover',
  };
  const autonomyDays = variant === 'comfort' ? 2 : 1;
  const headroom = variant === 'lean' ? 1 : variant === 'balanced' ? 1.15 : 1.25;

  // Battery must hold the night's energy for `autonomyDays` nights.
  const batteryNeed = (need.nightKwh * autonomyDays) / rules.batUse;

  const inverterNeed = load.peakW / 1000 / rules.invLoad;
  const inverter = pickInverter(inverterNeed * (variant === 'lean' ? 1 : 1.05));
  const inverterCount = inverter.kw >= 8 && inverterNeed > 8 ? 2 : 1;

  // Panels must make the day's energy, with headroom so the battery can
  // recharge after cloudy days (Comfort gets the most headroom).
  const panels = Math.max(1, Math.ceil((need.pvKwp * headroom * 1000) / PANEL_W));
  const pvKwp = roundUp1((panels * PANEL_W) / 1000);

  const batteryParts = pickBatteries(batteryNeed * headroom, prices);
  const batteryKwh = batteryParts.reduce(
    (s, p) => s + p.qty * (p.priceId === 'srne-10k' ? 10.24 : 5.12),
    0,
  );

  const parts: BuildPart[] = [
    {
      priceId: inverter.priceId,
      name: prices[inverter.priceId]?.name ?? 'Inverter',
      qty: inverterCount,
      unitCost: prices[inverter.priceId]?.price ?? 0,
      cost: inverterCount * (prices[inverter.priceId]?.price ?? 0),
    },
    {
      priceId: 'jinko-650',
      name: prices['jinko-650']?.name ?? 'Solar panel',
      qty: panels,
      unitCost: prices['jinko-650']?.price ?? 0,
      cost: panels * (prices['jinko-650']?.price ?? 0),
    },
    ...batteryParts,
  ];

  // Cost the parts, then price the protection in the recommended mode
  // (individual lines, or one pre-made box) — no percentage markup.
  const partsCost = parts.reduce((s, p) => s + p.cost, 0);
  const priceNumbers: Record<string, number> = Object.fromEntries(
    Object.entries(prices).map(([k, v]) => [k, v.price]),
  );
  const bosInput: BosInput = {
    kind: 'built',
    panels,
    batteryKwh,
    batteryVoltageV: 48,
    inverterKw: inverter.kw * inverterCount,
    continuousW: inverter.kw * inverterCount * 1000 * INVERTER_CONTINUOUS_FRACTION,
  };
  const bos = bosTotalFor(recommendBosMode(bosInput, priceNumbers).mode, bosInput, priceNumbers);
  const installCost = prices['install-built']?.price ?? 150000;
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
    notes.push(
      `${roundUp1(batteryKwh)} kWh of lithium battery — about ${roundUp1(batteryKwh * rules.batUse)} kWh usable at 80% depth of discharge.`,
    );
  }

  return {
    variant,
    label: labels[variant],
    autonomyDays,
    inverterKw: inverter.kw * inverterCount,
    inverterName: prices[inverter.priceId]?.name ?? 'Inverter',
    batteryKwh: roundUp1(batteryKwh),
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
): CustomBuild[] {
  if (load.dailyKwh <= 0) return [];
  // Two 8 kW inverters in parallel are the biggest right-sized build.
  // A load needing more inverter than that is out of scope — returning
  // a build anyway would present an under-covering system as a fit.
  if (inverterNeedKw(load.peakW, rules) > 16) return [];
  return (['lean', 'balanced', 'comfort'] as const).map((v) =>
    buildVariant(v, load, need, prices, rules),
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
  const install = isKit ? 0 : (prices['install-built']?.price ?? 150000);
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
    batteryLifeYears = 9,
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
