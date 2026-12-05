/**
 * Solar Planner by ArchibongHQ — brand-parameterized part picks.
 *
 * Brand knowledge lives here and in brands.json ONLY: the brand to
 * priceId maps are in brands.json (one source of truth per price —
 * no price is duplicated here), and these pick functions resolve a
 * selected brand through those maps. The optimizer holds no brand
 * prices and there is no second brand list anywhere.
 *
 * A brand with no verified price contributes NOTHING to a total
 * (never a naira-zero part): the pick returns null / an empty list
 * and the caller flags the build as excluding unpriced items.
 *
 * The two price bases have one switch, `PriceBasis`, threaded
 * through the optimizer and the quote-check engine — never a second
 * picker, and the two bases are never mixed in one total.
 */

import { roundUp1 } from './sizing';
import type { BatteryClass } from './sizing';
import brandsData from '../data/brands.json';
import pricesData from '../data/prices.json';

export type PriceBasis = 'retail' | 'installer';

/** Which brand is picked per component class (brand ids from brands.json). */
export interface BrandSelection {
  inverter?: string;
  battery?: string;
  panel?: string;
}

/** Recommended defaults: Deye inverter / Pylontech battery / Jinko panel. */
export const DEFAULT_BRAND_SELECTION: Required<BrandSelection> = {
  inverter: 'deye',
  battery: 'pylontech',
  panel: 'jinko',
};

/** Best-value alternatives: Growatt inverter / Felicity battery / Jinko panel. */
export const BEST_VALUE_BRAND_SELECTION: Required<BrandSelection> = {
  inverter: 'growatt',
  battery: 'felicity',
  panel: 'jinko',
};

/** A price lookup: the optimizer's PriceMap satisfies this shape. */
export interface PriceLookup {
  [priceId: string]: { price: number; name: string; stock?: string };
}

const DEFAULT_PRICES: PriceLookup = Object.fromEntries(
  pricesData.prices.map((p) => [
    p.id,
    { price: p.price, name: p.name, stock: (p as { stock?: string }).stock },
  ]),
);

interface BrandModel {
  name: string;
  priceId: string | null;
  note?: string;
  unpricedReason?: string;
}

interface BrandEntry {
  id: string;
  name: string;
  models: BrandModel[];
}

const BRANDS = brandsData as unknown as {
  inverters: BrandEntry[];
  batteries: BrandEntry[];
  panels: BrandEntry[];
  defaults: { inverter: string; battery: string; panel: string };
  bestValue: { inverter: string; battery: string; panel: string };
};

/**
 * Nameplate sizes, read off the model names in brands.json and the
 * price entries they point at. This table is the pick functions'
 * knowledge of what a model IS (its kW / kWh / watts) — the prices
 * themselves still come only from the price map.
 */
const INVERTER_KW: Record<string, { kw: number; voltageV?: 24 }> = {
  'deye-6k': { kw: 6 },
  'deye-8k': { kw: 8 },
  'growatt-6k': { kw: 6 },
  'sako-6k2': { kw: 6.2 },
  'sako-2k': { kw: 2 },
  // 24 V only: never picked for a 48 V build.
  'srne-3k3': { kw: 3.3, voltageV: 24 },
  'itel-8k': { kw: 8 },
  'cola-6k2': { kw: 6.2 },
  'hisense-6k': { kw: 6 },
};

const BATTERY_KWH: Record<string, { kwh: number; voltageV?: 24 }> = {
  'felicity-5k': { kwh: 5.12 },
  'felicity-10k': { kwh: 10 },
  'pylontech-uf5000': { kwh: 5.12 },
  'deye-5k12': { kwh: 5.12 },
  'deiry-17k': { kwh: 17 },
  'deiry-3k7': { kwh: 3.7 },
  'growatt-hope-5k': { kwh: 5.12 },
  'hisense-5k': { kwh: 5.12 },
  'cworth-5k': { kwh: 5.12 },
  'africell-5k1': { kwh: 5.1 },
  'srne-10k': { kwh: 10.24 },
  'firman-10k': { kwh: 10 },
  // 25.6 V pack: for 24 V systems only, never a 48 V build.
  'firman-5k': { kwh: 5, voltageV: 24 },
};

const PANEL_WATTS: Record<string, number> = {
  'jinko-615': 615,
  'jinko-650': 650,
  'jinko-715': 715,
  'longi-620': 620,
  'longi-himo5-550': 550,
  'canadian-hiku6-550': 550,
  'cworth-500': 500,
};

/** Default model per panel brand (the brand's standard pick). */
const PANEL_DEFAULT_MODEL: Record<string, string> = {
  jinko: 'jinko-650',
  longi: 'longi-620',
  canadian: 'canadian-hiku6-550',
  cworth: 'cworth-500',
};

export interface InverterPick {
  priceId: string;
  name: string;
  /** Nameplate of one unit, kW. */
  kw: number;
  /** Units in parallel (2 above the largest single unit). */
  qty: number;
  unitCost: number;
  cost: number;
}

export interface BatteryPickPart {
  priceId: string;
  name: string;
  /** Packs, or kWh for a per-kWh (tubular / installer-average) part. */
  qty: number;
  unitCost: number;
  cost: number;
  /** Total energy of this line, kWh. */
  kwh: number;
}

export interface PanelPick {
  priceId: string;
  name: string;
  watts: number;
  count: number;
  unitCost: number;
  cost: number;
}

function priced(
  model: BrandModel,
  prices: PriceLookup,
): { priceId: string; price: number; name: string } | null {
  if (model.priceId == null) return null;
  const entry = prices[model.priceId];
  if (!entry || entry.price <= 0) return null;
  // An out-of-stock model is not a pick: budgeting on a part the
  // buyer cannot buy would understate the build.
  if (entry.stock === 'out') return null;
  return { priceId: model.priceId, price: entry.price, name: entry.name };
}

function brandOf(list: BrandEntry[], id: string): BrandEntry | undefined {
  return list.find((b) => b.id === id);
}

/**
 * Smallest priced 48 V model of the selected brand that covers the
 * need; above the largest single unit, units in parallel. Returns
 * null when the brand has no priced 48 V model covering the need —
 * the caller then contributes nothing for the inverter and flags
 * the build (never a naira-zero part). An unknown brand id is also
 * null, never a crash.
 */
export function pickInverter(
  needKw: number,
  selection?: BrandSelection,
  prices: PriceLookup = DEFAULT_PRICES,
): InverterPick | null {
  const brandId = selection?.inverter ?? DEFAULT_BRAND_SELECTION.inverter;
  const brand = brandOf(BRANDS.inverters, brandId);
  if (!brand) return null;
  const options = brand.models
    .map((m) => {
      const p = priced(m, prices);
      if (!p) return null;
      const spec = INVERTER_KW[p.priceId];
      if (!spec || spec.voltageV === 24) return null;
      return { ...p, kw: spec.kw };
    })
    .filter((o): o is NonNullable<typeof o> => o != null)
    .sort((a, b) => a.kw - b.kw);
  if (options.length === 0) return null;
  const single = options.find((o) => o.kw >= needKw);
  if (single) {
    return { priceId: single.priceId, name: single.name, kw: single.kw, qty: 1, unitCost: single.price, cost: single.price };
  }
  const biggest = options[options.length - 1];
  const qty = Math.ceil(needKw / biggest.kw);
  return {
    priceId: biggest.priceId,
    name: biggest.name,
    kw: biggest.kw,
    qty,
    unitCost: biggest.price,
    cost: qty * biggest.price,
  };
}

/** Battery class implied by a brand selection: tubular is a class, the rest are lithium. */
export function batteryClassForSelection(selection?: BrandSelection): BatteryClass {
  return selection?.battery === 'tubular' ? 'tubular' : 'lithium';
}

/**
 * Cheapest mix of the selected brand's priced 48 V models covering
 * the nameplate need. Tubular is priced per kWh from the installer
 * rate, so its part carries the nameplate kWh as its quantity.
 * Returns [] when the brand has no priced model — the caller
 * contributes nothing for the battery and flags the build.
 */
export function pickBattery(
  needKwh: number,
  selection?: BrandSelection,
  prices: PriceLookup = DEFAULT_PRICES,
): BatteryPickPart[] {
  const brandId = selection?.battery ?? DEFAULT_BRAND_SELECTION.battery;
  if (brandId === 'tubular') {
    const entry = prices['tubular-installer-avg'];
    if (!entry || entry.price <= 0) return [];
    const qty = roundUp1(needKwh);
    return [
      {
        priceId: 'tubular-installer-avg',
        name: entry.name,
        qty,
        unitCost: entry.price,
        cost: qty * entry.price,
        kwh: qty,
      },
    ];
  }
  const brand = brandOf(BRANDS.batteries, brandId);
  if (!brand) return [];
  const options = brand.models
    .map((m) => {
      const p = priced(m, prices);
      if (!p) return null;
      const spec = BATTERY_KWH[p.priceId];
      if (!spec || spec.voltageV === 24) return null;
      return { ...p, kwh: spec.kwh };
    })
    .filter((o): o is NonNullable<typeof o> => o != null)
    .sort((a, b) => a.kwh - b.kwh);
  if (options.length === 0 || needKwh <= 0) return [];
  if (options.length === 1) {
    const o = options[0];
    const qty = Math.ceil(needKwh / o.kwh);
    return [{ priceId: o.priceId, name: o.name, qty, unitCost: o.price, cost: qty * o.price, kwh: qty * o.kwh }];
  }
  // Two-model brands: try every count of the big pack and fill the
  // rest with the small pack, keeping the cheapest mix (the same
  // cheapest-mix rule the optimizer always used).
  const [small, big] = [options[0], options[options.length - 1]];
  let best: BatteryPickPart[] | null = null;
  let bestCost = Infinity;
  const maxBig = Math.ceil(needKwh / big.kwh);
  for (let nBig = 0; nBig <= maxBig; nBig++) {
    const remaining = needKwh - nBig * big.kwh;
    const nSmall = remaining > 0 ? Math.ceil(remaining / small.kwh) : 0;
    const parts: BatteryPickPart[] = [];
    if (nBig > 0) {
      parts.push({
        priceId: big.priceId,
        name: big.name,
        qty: nBig,
        unitCost: big.price,
        cost: nBig * big.price,
        kwh: nBig * big.kwh,
      });
    }
    if (nSmall > 0) {
      parts.push({
        priceId: small.priceId,
        name: small.name,
        qty: nSmall,
        unitCost: small.price,
        cost: nSmall * small.price,
        kwh: nSmall * small.kwh,
      });
    }
    const cost = parts.reduce((s, p) => s + p.cost, 0);
    if (cost < bestCost) {
      bestCost = cost;
      best = parts;
    }
  }
  return best ?? [];
}

/**
 * Panels of the selected panel's watts: the count follows the
 * SELECTED panel (a 615 W pick needs more panels than a 650 W pick
 * for the same kWp). `selection.panel` may be a brand id (the
 * brand's default model) or a model priceId such as 'jinko-615'.
 * Returns null when the brand/model has no priced panel.
 */
export function pickPanels(
  needKwp: number,
  selection?: BrandSelection,
  prices: PriceLookup = DEFAULT_PRICES,
): PanelPick | null {
  const sel = selection?.panel ?? DEFAULT_BRAND_SELECTION.panel;
  let priceId: string | undefined;
  if (PANEL_WATTS[sel] != null) {
    priceId = sel;
  } else {
    priceId = PANEL_DEFAULT_MODEL[sel];
  }
  if (!priceId) return null;
  const entry = prices[priceId];
  if (!entry || entry.price <= 0 || entry.stock === 'out') return null;
  const watts = PANEL_WATTS[priceId];
  const count = Math.max(1, Math.ceil((needKwp * 1000) / watts));
  return { priceId, name: entry.name, watts, count, unitCost: entry.price, cost: count * entry.price };
}

/**
 * Priced panel model with the given watts (cheapest in-stock one
 * when several brands share the watts) — for the quote-check engine,
 * which prices a user-entered spec by watts rather than by brand.
 */
export function panelModelByWatts(
  watts: number,
  prices: PriceLookup = DEFAULT_PRICES,
): { priceId: string; name: string; watts: number; unitCost: number } | null {
  const candidates = Object.entries(PANEL_WATTS)
    .filter(([id, w]) => w === watts && prices[id] && prices[id].price > 0 && prices[id].stock !== 'out')
    .map(([id]) => ({ priceId: id, name: prices[id].name, watts, unitCost: prices[id].price }))
    .sort((a, b) => a.unitCost - b.unitCost);
  return candidates[0] ?? null;
}

// ---------------------------------------------------------------------------
// Installer-average basis (the second price basis — one switch)
// ---------------------------------------------------------------------------

/**
 * Generic hybrid inverter at the installer-average rate (about
 * ₦95,000/kVA), snapped to the stocked sizes 6 / 8 / 16 kVA.
 * Returns null when the generic entry is missing from the price map.
 */
export function installerInverterPick(
  needKw: number,
  prices: PriceLookup = DEFAULT_PRICES,
): { priceId: string; name: string; kw: number; qty: number; unitCost: number; cost: number } | null {
  const entry = prices['hybrid-installer-avg'];
  if (!entry || entry.price <= 0) return null;
  const kw = needKw <= 6 ? 6 : needKw <= 8 ? 8 : 16;
  const qty = kw === 16 ? 2 : 1;
  const unitKw = kw / qty;
  return {
    priceId: 'hybrid-installer-avg',
    name: entry.name,
    kw: unitKw,
    qty,
    unitCost: entry.price * unitKw,
    cost: kw * entry.price,
  };
}

/**
 * Generic LiFePO4 battery at the installer-average rate (₦130,000/
 * kWh), snapped to 5.12 kWh packs. Returns [] when the generic
 * entry is missing.
 */
export function installerBatteryParts(
  needKwh: number,
  prices: PriceLookup = DEFAULT_PRICES,
): BatteryPickPart[] {
  const entry = prices['lifepo4-installer-avg'];
  if (!entry || entry.price <= 0 || needKwh <= 0) return [];
  const packKwh = 5.12;
  const packs = Math.ceil(needKwh / packKwh);
  const kwh = packs * packKwh;
  return [
    {
      priceId: 'lifepo4-installer-avg',
      name: entry.name,
      qty: kwh,
      unitCost: entry.price,
      cost: kwh * entry.price,
      kwh,
    },
  ];
}

/**
 * Installer-basis panels: the 615 W panel at the installer rate
 * (₦135,000). Returns null when that entry is missing.
 */
export function installerPanelPick(
  needKwp: number,
  prices: PriceLookup = DEFAULT_PRICES,
): PanelPick | null {
  const entry = prices['jinko-615'];
  if (!entry || entry.price <= 0 || entry.stock === 'out') return null;
  const count = Math.max(1, Math.ceil((needKwp * 1000) / 615));
  return { priceId: 'jinko-615', name: entry.name, watts: 615, count, unitCost: entry.price, cost: count * entry.price };
}

/** Installer-average panel rate per watt, derived from the 615 W installer price. */
export function installerPanelRatePerWatt(prices: PriceLookup = DEFAULT_PRICES): number | null {
  const entry = prices['jinko-615'];
  if (!entry || entry.price <= 0) return null;
  return entry.price / 615;
}
