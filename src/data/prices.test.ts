import { describe, expect, it } from 'vitest';
import pricesData from './prices.json';

type PriceEntry = {
  id: string;
  name: string;
  plain: string;
  price: number;
  note?: string;
  range?: string;
  source?: string;
  url?: string;
  stock?: string;
  unit?: string;
};
const PRICES = pricesData.prices as PriceEntry[];
const byId = new Map(PRICES.map((p) => [p.id, p]));

/** Entries added in v3 (4 Dec 2026) — each must carry its date or derivation in the note.
 * deriy-14k is a v3 amendment, added 7 Dec 2026 (its own note carries the date). */
const NEW_IDS = [
  'jinko-615',
  'longi-620',
  'longi-himo5-550',
  'canadian-hiku6-550',
  'cworth-500',
  'lifepo4-installer-avg',
  'hybrid-installer-avg',
  'deiry-17k',
  'africell-5k1',
  'deye-5k12',
  'deiry-3k7',
  'sako-6k2',
  'sako-2k',
  'install-small',
  'install-large',
  'install-xl',
  'tubular-installer-avg',
  'itel-8k',
  'deriy-14k',
];

describe('prices.json v3 (4 Dec 2026)', () => {
  it('has 77 entries: the 59 from v2, minus install-built, plus 19 new', () => {
    expect(pricesData.version).toBe(3);
    expect(pricesData.lastChecked).toBe('2026-12-04');
    expect(PRICES.length).toBe(77);
    expect(NEW_IDS.length).toBe(19);
    for (const id of NEW_IDS) {
      expect(byId.has(id), `${id} is in the file`).toBe(true);
    }
  });

  it('has unique ids and no zero or negative price anywhere', () => {
    expect(new Set(PRICES.map((p) => p.id)).size).toBe(PRICES.length);
    for (const p of PRICES) {
      expect(p.price, `${p.id} has a positive price`).toBeGreaterThan(0);
    }
  });

  it('gives every entry a source and a note', () => {
    for (const p of PRICES) {
      expect(p.source, `${p.id} has a source`).toBeTruthy();
      expect(p.note, `${p.id} has a note`).toBeTruthy();
    }
  });

  it('dates every new entry or records its derivation in the note', () => {
    for (const id of NEW_IDS) {
      const p = byId.get(id)!;
      const dated = /(Dec 2026|Nov 2026|Nov 2024|Aug\/Sep 2026|Aug 2026|Sep 2026|Oct 2026|4 Dec 2026)/.test(p.note ?? '');
      const derived = (p.source ?? '').startsWith('Derived');
      // sako-2k is undated by design: its note must say so, not fake a date.
      const flaggedUndated = (p.note ?? '').includes('UNDATED');
      expect(dated || derived || flaggedUndated, `${id} carries a date, a derivation, or an undated flag`).toBe(true);
    }
  });

  it('lets derived/basis entries carry a derivation note instead of a listing URL (E16)', () => {
    for (const id of ['lifepo4-installer-avg', 'hybrid-installer-avg', 'tubular-installer-avg']) {
      const p = byId.get(id)!;
      expect(p.source).toBe('Derived: installer-average basis');
      expect(p.url, `${id} has no listing URL`).toBeUndefined();
      expect(p.note, `${id} states its derivation`).toMatch(/DERIVED/);
      expect(p.unit, `${id} is priced per unit`).toBeTruthy();
    }
    expect(byId.get('lifepo4-installer-avg')!.price).toBe(130000);
    expect(byId.get('lifepo4-installer-avg')!.unit).toBe('per kWh');
    expect(byId.get('hybrid-installer-avg')!.price).toBe(95000);
    expect(byId.get('hybrid-installer-avg')!.unit).toBe('per kVA');
    expect(byId.get('tubular-installer-avg')!.price).toBe(80000);
    expect(byId.get('tubular-installer-avg')!.unit).toBe('per kWh');
  });

  it('never mixes the two price bases in one entry', () => {
    // A derived entry is a basis, not a retail listing: no store URL, no stock flag.
    for (const id of ['lifepo4-installer-avg', 'hybrid-installer-avg', 'tubular-installer-avg']) {
      const p = byId.get(id)!;
      expect(p.stock, `${id} has no stock flag`).toBeUndefined();
    }
  });

  it('supersedes the single install figure with the three tiers (P10)', () => {
    expect(byId.has('install-built'), 'install-built is gone').toBe(false);
    expect(byId.get('install-small')!.price).toBe(200000);
    expect(byId.get('install-large')!.price).toBe(300000);
    expect(byId.get('install-xl')!.price).toBe(400000);
    // The tier boundaries are recorded as a derivation, with the
    // ambiguity stated — not asserted as clean cuts (E13).
    expect(byId.get('install-small')!.note).toContain('15 of the 19');
    expect(byId.get('install-large')!.note).toContain('CHOSEN, not directly observed');
    expect(byId.get('install-large')!.note).toContain('₦210,000');
    expect(byId.get('install-xl')!.note).toContain('8 kVA inverter');
  });

  it('adds the new panels at their verified prices (P1, P2, P3)', () => {
    expect(byId.get('jinko-615')!.price).toBe(135000);
    expect(byId.get('longi-620')!.price).toBe(141000);
    expect(byId.get('longi-himo5-550')!.price).toBe(165000);
    expect(byId.get('canadian-hiku6-550')!.price).toBe(162000);
    expect(byId.get('cworth-500')!.price).toBe(115000);
    // Trina has only a range — no priced entry, never ₦0.
    expect(byId.has('trina-550'), 'no priced Trina entry').toBe(false);
    // The 650 W panel is kept, not replaced.
    expect(byId.get('jinko-650')!.price).toBe(156800);
  });

  it('adds the new batteries and inverters at their verified prices (P5, P8)', () => {
    expect(byId.get('deiry-17k')!.price).toBe(2300000);
    expect(byId.get('africell-5k1')!.price).toBe(950000);
    expect(byId.get('deye-5k12')!.price).toBe(977000);
    expect(byId.get('sako-6k2')!.price).toBe(450000);
    expect(byId.get('sako-2k')!.price).toBe(250000);
    expect(byId.get('itel-8k')!.price).toBe(880000);
  });

  it('flags the old and undated prices instead of presenting them as current (P6, P8)', () => {
    expect(byId.get('deiry-3k7')!.note).toContain('OLD');
    expect(byId.get('deiry-3k7')!.note).toContain('Nov 2024');
    expect(byId.get('sako-2k')!.note).toContain('UNDATED');
  });

  it('replaces the unverified Deye 8 kW price with the verified Jumia figure (P7/D5)', () => {
    const p = byId.get('deye-8k')!;
    expect(p.price).toBe(1392717);
    expect(p.source).toBe('Jumia');
    expect(p.stock).toBe('in');
    expect(p.note).toContain('RE-VERIFIED 4 Dec 2026');
    expect(p.note).toContain('₦1,575,000');
  });

  it('keeps the Felicity and Firman 10 kWh CDCare prices, with the market range alongside (P7/D5)', () => {
    // CDCare re-verified 4 Dec 2026 at the same price on both; the low
    // market figure did not hold as the market (wide range, CDCare live
    // at the top) — so the price stays and the range is recorded.
    expect(byId.get('felicity-10k')!.price).toBe(2417241.38);
    expect(byId.get('firman-10k')!.price).toBe(2413793.11);
    expect(byId.get('felicity-10k')!.note).toContain('RE-VERIFIED 4 Dec 2026');
    expect(byId.get('felicity-10k')!.note).toContain('₦1,723,950');
    expect(byId.get('firman-10k')!.note).toContain('RE-VERIFIED 4 Dec 2026');
    expect(byId.get('firman-10k')!.note).toContain('₦2,350,000');
  });

  it('keeps all the existing inverter prices (P9)', () => {
    expect(byId.get('deye-6k')!.price).toBe(520800);
    expect(byId.get('growatt-6k')!.price).toBe(509600);
    expect(byId.get('hisense-6k')!.price).toBe(404900);
    expect(byId.get('cola-6k2')!.price).toBe(482758.63);
    expect(byId.get('srne-3k3')!.price).toBe(432183.91);
  });

  it('records the E14 basis measurement in the file note', () => {
    expect(pricesData.note).toContain('E14 basis measurement');
    expect(pricesData.note).toContain('12.1% cheaper');
    expect(pricesData.note).toContain('₦2,970,000');
    expect(pricesData.note).toContain('₦2,610,000');
    expect(pricesData.note).toContain('Deye 6 kW, 1x Pylontech UF5000 5.12 kWh');
    // F3: the stale install-fallback sentence is gone, not reworded.
    expect(pricesData.note).not.toContain('₦150,000 install fallback');
    expect(pricesData.note).not.toContain('₦2,600,000');
  });

  it('states the two bases are never mixed in the file note', () => {
    expect(pricesData.note).toContain('never mixed in one total');
  });
});
