import { describe, expect, it } from 'vitest';
import { quoteCheck, type QuoteSpec } from './quote';
import type { PriceMap } from './optimizer';
import pricesData from '../data/prices.json';

const priceMap: PriceMap = Object.fromEntries(
  pricesData.prices.map((p) => [
    p.id,
    { id: p.id, name: p.name, plain: p.plain, price: p.price },
  ]),
);

/** 6 kVA inverter, 5.12 kWh battery, 4 panels — the reference-build spec. */
const SPEC_615: QuoteSpec = { inverterKva: 6, batteryKwh: 5.12, panelCount: 4, panelWatts: 615 };
const SPEC_650: QuoteSpec = { inverterKva: 6, batteryKwh: 5.12, panelCount: 4, panelWatts: 650 };

describe('quote-check engine (C2/E8)', () => {
  it('defaults to the installer-average basis', () => {
    // Installer leg, hand-computed: inverter 6 x ₦95,000 = ₦570,000;
    // battery 5.12 x ₦130,000 = ₦665,600; panels 4 x ₦135,000 =
    // ₦540,000; install tier (6 kVA) ₦300,000; delivery ₦50,000;
    // VAT 7.5% on parts (₦1,775,600) = ₦133,170. Total ₦2,258,770,
    // rounded to the nearest ₦10,000.
    const r = quoteCheck(SPEC_615, 2500000, priceMap);
    expect(r.priced).toBe(true);
    if (!r.priced) return;
    expect(r.basis).toBe('installer');
    expect(r.estimateNGN).toBe(2260000);
    expect(r.breakdown.inverterNGN).toBe(570000);
    expect(r.breakdown.batteryNGN).toBe(665600);
    expect(r.breakdown.panelsNGN).toBe(540000);
    expect(r.breakdown.installNGN).toBe(300000);
    expect(r.breakdown.deliveryNGN).toBe(50000);
    expect(r.breakdown.vatNGN).toBe(133170);
  });

  it('returns the % above the estimate for the quote typed in', () => {
    const r = quoteCheck(SPEC_615, 2500000, priceMap);
    expect(r.priced).toBe(true);
    if (!r.priced) return;
    // (2,500,000 − 2,260,000) / 2,260,000 = +10.6%.
    expect(r.pctAboveEstimate).toBeCloseTo(10.6, 1);
    const below = quoteCheck(SPEC_615, 2000000, priceMap);
    expect(below.priced).toBe(true);
    if (!below.priced) return;
    expect(below.pctAboveEstimate).toBeLessThan(0);
  });

  it('prices the retail basis from branded listings', () => {
    // Retail leg, hand-computed: Deye 6 kW ₦520,800; Pylontech
    // 5.12 kWh ₦1,098,900; 4x Jinko 650 W ₦627,200; install
    // ₦300,000; delivery ₦50,000; VAT ₦168,518. Total ₦2,765,418,
    // rounded to the nearest ₦10,000.
    const r = quoteCheck(SPEC_650, 2500000, priceMap, 'retail');
    expect(r.priced).toBe(true);
    if (!r.priced) return;
    expect(r.basis).toBe('retail');
    expect(r.estimateNGN).toBe(2770000);
    expect(r.breakdown.inverterNGN).toBe(520800);
    expect(r.breakdown.batteryNGN).toBe(1098900);
    expect(r.breakdown.panelsNGN).toBe(627200);
  });

  it('uses a quoted install figure when the user gives one', () => {
    const r = quoteCheck({ ...SPEC_615, installNGN: 150000 }, 2500000, priceMap);
    expect(r.priced).toBe(true);
    if (!r.priced) return;
    expect(r.breakdown.installNGN).toBe(150000);
    expect(r.estimateNGN).toBe(2110000);
  });

  it('never mixes the two bases in one total', () => {
    // The function takes exactly one basis: the retail leg prices
    // every part from branded listings and the installer leg every
    // part from the generic rates. Neither total contains a leg
    // from the other basis.
    const retail = quoteCheck(SPEC_650, 2500000, priceMap, 'retail');
    const installer = quoteCheck(SPEC_650, 2500000, priceMap, 'installer');
    expect(retail.priced && installer.priced).toBe(true);
    if (!retail.priced || !installer.priced) return;
    expect(retail.breakdown.batteryNGN).toBe(1098900);
    expect(retail.breakdown.inverterNGN).toBe(520800);
    expect(installer.breakdown.batteryNGN).toBe(665600);
    expect(installer.breakdown.inverterNGN).toBe(570000);
    expect(retail.estimateNGN).not.toBe(installer.estimateNGN);
  });

  it('returns the cannot-price state, never a number, for an unpriceable spec', () => {
    const r = quoteCheck({ ...SPEC_650, panelWatts: 999 }, 2500000, priceMap, 'retail');
    expect(r.priced).toBe(false);
    if (r.priced) return;
    expect(r.reason).toMatch(/Cannot price this spec/);
    expect(r.basis).toBe('retail');
    const bad = quoteCheck({ inverterKva: 0, batteryKwh: 5.12, panelCount: 4, panelWatts: 650 }, 2500000, priceMap);
    expect(bad.priced).toBe(false);
    const huge = quoteCheck({ ...SPEC_650, inverterKva: 20 }, 2500000, priceMap, 'retail');
    expect(huge.priced).toBe(false);
  });
});
