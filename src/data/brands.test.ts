import { describe, expect, it } from 'vitest';
import brandsData from './brands.json';
import pricesData from './prices.json';

type BrandModel = {
  name: string;
  priceId: string | null;
  note?: string;
  unpricedReason?: string;
};
type Brand = {
  id: string;
  name: string;
  positioning: string;
  models: BrandModel[];
  note?: string;
  compatibility?: string;
  recommended?: boolean;
};
type BrandsFile = {
  defaults: { inverter: string; battery: string; panel: string };
  bestValue: { inverter: string; battery: string; panel: string };
  inverters: Brand[];
  batteries: Brand[];
  panels: Brand[];
};

const BRANDS = brandsData as unknown as BrandsFile;
const PRICE_IDS = new Set((pricesData.prices as { id: string }[]).map((p) => p.id));
const ALL: [string, Brand][] = [
  ...BRANDS.inverters.map((b): [string, Brand] => ['inverter', b]),
  ...BRANDS.batteries.map((b): [string, Brand] => ['battery', b]),
  ...BRANDS.panels.map((b): [string, Brand] => ['panel', b]),
];

const POSITIONINGS = new Set(['premium', 'best value', 'budget', 'most available']);

describe('brands.json (4 Dec 2026)', () => {
  it('lists 14 inverters, 13 batteries and 6 panels', () => {
    expect(BRANDS.inverters.length).toBe(14);
    expect(BRANDS.batteries.length).toBe(13);
    expect(BRANDS.panels.length).toBe(6);
  });

  it('has unique brand ids per class and a positioning from the allowed set', () => {
    for (const [cls, brands] of [
      ['inverter', BRANDS.inverters],
      ['battery', BRANDS.batteries],
      ['panel', BRANDS.panels],
    ] as const) {
      expect(new Set(brands.map((b) => b.id)).size, `${cls} ids are unique`).toBe(brands.length);
      for (const b of brands) {
        expect(b.name, `${b.id} has a display name`).toBeTruthy();
        expect(POSITIONINGS.has(b.positioning), `${b.id} positioning is one of the four`).toBe(true);
        expect(b.models.length, `${b.id} has at least one model`).toBeGreaterThan(0);
      }
    }
  });

  it('gives every model a priceId or an explicit unpriced reason — never a ₦0 price', () => {
    for (const [, b] of ALL) {
      for (const m of b.models) {
        if (m.priceId == null) {
          expect(m.unpricedReason, `${b.id} / ${m.name} states why it is unpriced`).toBeTruthy();
        } else {
          expect(m.unpricedReason, `${b.id} / ${m.name} is priced, so no unpriced reason`).toBeUndefined();
        }
      }
    }
  });

  it('points every priceId at a real entry in prices.json (one source of truth)', () => {
    for (const [, b] of ALL) {
      for (const m of b.models) {
        if (m.priceId != null) {
          expect(PRICE_IDS.has(m.priceId), `${b.id} / ${m.name} priceId ${m.priceId} exists`).toBe(true);
        }
      }
    }
  });

  it('records the recommended defaults: Deye inverter, Pylontech battery, Jinko panel', () => {
    expect(BRANDS.defaults).toEqual({ inverter: 'deye', battery: 'pylontech', panel: 'jinko' });
    const inv = BRANDS.inverters.find((b) => b.id === 'deye')!;
    const bat = BRANDS.batteries.find((b) => b.id === 'pylontech')!;
    const pan = BRANDS.panels.find((b) => b.id === 'jinko')!;
    expect(inv.recommended).toBe(true);
    expect(inv.positioning).toBe('premium');
    expect(bat.recommended).toBe(true);
    expect(bat.positioning).toBe('premium');
    expect(pan.recommended).toBe(true);
  });

  it('surfaces the best-value alternatives alongside the defaults', () => {
    expect(BRANDS.bestValue).toEqual({ inverter: 'growatt', battery: 'felicity', panel: 'jinko' });
    expect(BRANDS.inverters.find((b) => b.id === 'growatt')!.positioning).toBe('best value');
    expect(BRANDS.batteries.find((b) => b.id === 'felicity')!.positioning).toBe('best value');
  });

  it('marks Felicity the most-available inverter and SAKO the budget pick', () => {
    expect(BRANDS.inverters.find((b) => b.id === 'felicity')!.positioning).toBe('most available');
    expect(BRANDS.inverters.find((b) => b.id === 'sako')!.positioning).toBe('budget');
  });

  it('lists Trina as unpriced with its range in the reason, never ₦0', () => {
    const trina = BRANDS.panels.find((b) => b.id === 'trina')!;
    expect(trina.models).toHaveLength(1);
    expect(trina.models[0].priceId).toBeNull();
    expect(trina.models[0].unpricedReason).toContain('₦120,000–₦160,000');
    expect(trina.models[0].unpricedReason).toContain('Sep 2026');
  });

  it('lists the unpriced premium (Victron) and the unpriced mid-tier (Dyness) honestly', () => {
    const victron = BRANDS.inverters.find((b) => b.id === 'victron')!;
    expect(victron.positioning).toBe('premium');
    expect(victron.models[0].priceId).toBeNull();
    expect(victron.models[0].unpricedReason).toContain('₦900,000');
    const dyness = BRANDS.batteries.find((b) => b.id === 'dyness')!;
    expect(dyness.models[0].priceId).toBeNull();
    expect(dyness.models[0].unpricedReason).toBeTruthy();
  });

  it('keeps the tubular class as the budget battery, priced per kWh', () => {
    const tubular = BRANDS.batteries.find((b) => b.id === 'tubular')!;
    expect(tubular.positioning).toBe('budget');
    expect(tubular.models[0].priceId).toBe('tubular-installer-avg');
    expect(tubular.note).toContain('50% depth of discharge');
    expect(tubular.note).toContain('year 4');
  });

  it('records the compatibility notes the research gives', () => {
    expect(BRANDS.inverters.find((b) => b.id === 'deye')!.compatibility).toContain('Deye batteries');
    expect(BRANDS.batteries.find((b) => b.id === 'pylontech')!.compatibility).toContain('Widest inverter support');
    expect(BRANDS.batteries.find((b) => b.id === 'deye')!.compatibility).toContain('Deye inverters');
  });

  it('prices itel from the verified Jumia listing', () => {
    const itel = BRANDS.inverters.find((b) => b.id === 'itel')!;
    expect(itel.models[0].priceId).toBe('itel-8k');
  });

  it('never duplicates a price in this file — models carry priceIds only', () => {
    // Ranges cited inside unpriced reasons (₦ figures in prose) are
    // citations, not prices — but no numeric price field may appear.
    const raw = JSON.stringify(brandsData);
    expect(raw).not.toContain('"price":');
  });
});
