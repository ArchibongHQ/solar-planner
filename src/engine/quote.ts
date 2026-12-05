/**
 * Solar Planner by ArchibongHQ — quote-check engine (C2/E8).
 *
 * Prices a user-entered spec from prices.json and returns how far
 * the quote they type in sits above or below our priced estimate.
 *
 * Price basis: exactly ONE basis per call — 'installer' (default)
 * or 'retail' — and the result carries the basis used. An installer
 * quote is an installer price, so the default is the
 * installer-average basis: compared against branded retail, a fair
 * installer quote would read overpriced. The two bases are never
 * mixed in one total: the retail leg prices every part from branded
 * listings, the installer leg prices every part from the generic
 * installer-average rates.
 *
 * Estimate shape (same shape as the optimizer's totals, minus the
 * itemised protection lines — a quote spec carries no protection
 * detail, so protection is excluded and the result says so):
 * parts + tiered install + delivery + 7.5% VAT on the parts,
 * rounded to the nearest ₦10,000.
 *
 * A spec with no matching prices returns the cannot-price state,
 * NEVER a number.
 */

import {
  installerBatteryParts,
  installerInverterPick,
  installerPanelRatePerWatt,
  panelModelByWatts,
  pickBattery,
  pickInverter,
  type PriceBasis,
} from './brands';
import { installCostForKva, type PriceMap } from './optimizer';

const VAT_RATE = 0.075;

/** A user-entered system spec to price. */
export interface QuoteSpec {
  /** Inverter size, kVA. */
  inverterKva: number;
  /** Battery size, kWh. */
  batteryKwh: number;
  /** Number of panels. */
  panelCount: number;
  /** Watts of one panel. */
  panelWatts: number;
  /** Install cost the user was quoted, when they know it. Otherwise the tiered install figure is used. */
  installNGN?: number;
}

export interface QuoteBreakdown {
  inverterNGN: number;
  batteryNGN: number;
  panelsNGN: number;
  installNGN: number;
  deliveryNGN: number;
  vatNGN: number;
}

export type QuoteCheckResult =
  | {
      priced: true;
      /** The one basis this estimate was priced on. */
      basis: PriceBasis;
      estimateNGN: number;
      quoteNGN: number;
      /** (quote − estimate) / estimate, in percent: positive means the quote is above our estimate. */
      pctAboveEstimate: number;
      breakdown: QuoteBreakdown;
      /** What the estimate does not cover. */
      excludes: string;
    }
  | {
      priced: false;
      basis: PriceBasis;
      reason: string;
    };

function round10k(n: number): number {
  return Math.round(n / 10000) * 10000;
}

/**
 * Price a spec on one basis and compare it with a quote.
 * `quoteNGN` is what the user was quoted; `spec.installNGN`, when
 * given, is the install figure inside that quote. Returns the
 * cannot-price state when any leg of the spec has no matching price.
 */
export function quoteCheck(
  spec: QuoteSpec,
  quoteNGN: number,
  prices: PriceMap,
  basis: PriceBasis = 'installer',
): QuoteCheckResult {
  const cannot = (reason: string): QuoteCheckResult => ({ priced: false, basis, reason });
  if (
    !Number.isFinite(spec.inverterKva) ||
    !Number.isFinite(spec.batteryKwh) ||
    !Number.isFinite(spec.panelCount) ||
    !Number.isFinite(spec.panelWatts) ||
    !Number.isFinite(quoteNGN) ||
    spec.inverterKva <= 0 ||
    spec.batteryKwh <= 0 ||
    spec.panelCount <= 0 ||
    spec.panelWatts <= 0 ||
    quoteNGN <= 0
  ) {
    return cannot('Cannot price this spec: every size in the spec must be a positive number.');
  }

  let inverterNGN: number;
  let batteryNGN: number;
  let panelsNGN: number;

  if (basis === 'installer') {
    const inv = installerInverterPick(spec.inverterKva, prices);
    if (!inv) return cannot('Cannot price this spec: no installer-average inverter rate on file.');
    inverterNGN = inv.cost;
    const batteryParts = installerBatteryParts(spec.batteryKwh, prices);
    if (batteryParts.length === 0) {
      return cannot('Cannot price this spec: no installer-average battery rate on file.');
    }
    batteryNGN = batteryParts.reduce((s, p) => s + p.cost, 0);
    const panelRate = installerPanelRatePerWatt(prices);
    if (panelRate == null) {
      return cannot('Cannot price this spec: no installer-average panel rate on file.');
    }
    panelsNGN = spec.panelCount * Math.round(panelRate * spec.panelWatts);
  } else {
    if (spec.inverterKva > 16) {
      return cannot('Cannot price this spec: above the 16 kVA right-sized range.');
    }
    const inv = pickInverter(spec.inverterKva, { inverter: 'deye' }, prices);
    if (!inv) return cannot('Cannot price this spec: no priced inverter covers this size.');
    inverterNGN = inv.cost;
    const batteryParts = pickBattery(spec.batteryKwh, { battery: 'pylontech' }, prices);
    if (batteryParts.length === 0) {
      return cannot('Cannot price this spec: no priced battery covers this size.');
    }
    batteryNGN = batteryParts.reduce((s, p) => s + p.cost, 0);
    const model = panelModelByWatts(spec.panelWatts, prices);
    if (!model) {
      return cannot(
        `Cannot price this spec: no priced panel at ${spec.panelWatts} W on file.`,
      );
    }
    panelsNGN = spec.panelCount * model.unitCost;
  }

  let installNGN: number;
  try {
    installNGN = spec.installNGN ?? installCostForKva(spec.inverterKva, prices);
  } catch {
    return cannot('Cannot price this spec: no install tier price on file for this size.');
  }
  const deliveryNGN = prices['delivery']?.price ?? 0;
  const partsNGN = inverterNGN + batteryNGN + panelsNGN;
  const vatNGN = Math.round(partsNGN * VAT_RATE);
  const estimateNGN = round10k(partsNGN + installNGN + deliveryNGN + vatNGN);
  return {
    priced: true,
    basis,
    estimateNGN,
    quoteNGN,
    pctAboveEstimate: Math.round(((quoteNGN - estimateNGN) / estimateNGN) * 1000) / 10,
    breakdown: { inverterNGN, batteryNGN, panelsNGN, installNGN, deliveryNGN, vatNGN },
    excludes: 'Itemised protection, cabling and earthing are not in this estimate: the spec carries no protection detail.',
  };
}
