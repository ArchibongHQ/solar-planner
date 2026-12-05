// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  buildPayload,
  emptyDraft,
  mailtoLink,
  MAX_SUBMIT_PHOTOS,
  parseDate,
  parsePositive,
  submitBuild,
  validateDraft,
  validateStep,
  whatsappLink,
  type SubmitDraft,
} from './submit';

function draftWith(over: Partial<SubmitDraft>): SubmitDraft {
  return { ...emptyDraft(), ...over };
}

describe('submit adapter', () => {
  it('requires the total, and only the total', () => {
    expect(validateStep(emptyDraft(), 1).totalNGN).toMatch(/required/);
    expect(validateStep(draftWith({ totalNGN: '1950000' }), 1)).toEqual({});
    expect(validateDraft(draftWith({ totalNGN: '1950000' }))).toEqual({});
  });

  it('rejects non-numbers and bad dates inline', () => {
    expect(validateStep(draftWith({ totalNGN: 'abc' }), 1).totalNGN).toBeDefined();
    expect(validateStep(draftWith({ totalNGN: '0' }), 1).totalNGN).toBeDefined();
    expect(validateStep(draftWith({ totalNGN: '100', dateBought: 'Nov 2026' }), 1).dateBought).toBeDefined();
    expect(validateStep(draftWith({ totalNGN: '100', dateBought: '2026-11' }), 1)).toEqual({});
    expect(validateStep(draftWith({ totalNGN: '100', inverterKva: 'six' }), 2).inverterKva).toBeDefined();
    expect(
      validateStep(draftWith({ totalNGN: '100', sourceLink: 'x.com/post' }), 6).sourceLink,
    ).toBeDefined();
    expect(parsePositive('')).toBeNull();
    expect(parsePositive('-5')).toBeNull();
    expect(parsePositive('250000')).toBe(250000);
    expect(parseDate('2026-11-07')).toBe('2026-11-07');
    expect(parseDate('7 Nov 2026')).toBeNull();
    // F9: the month and day are bounded, not just two digits.
    expect(parseDate('2026-13')).toBeNull();
    expect(parseDate('2026-00')).toBeNull();
    expect(parseDate('2026-11-32')).toBeNull();
    expect(parseDate('2026-11-00')).toBeNull();
    expect(parseDate('2026-12')).toBe('2026-12');
  });

  it('builds a payload with the total, parts and photo filenames + sizes', () => {
    const payload = buildPayload(
      draftWith({
        totalNGN: '1950000',
        city: 'Lagos',
        inverterKva: '6',
        inverterBrand: 'Deye',
        batteryKwh: '5.12',
        photos: [
          { name: 'inverter.jpg', size: 204800 },
          { name: 'panels.jpg', size: 102400 },
        ],
      }),
    );
    expect(payload).toContain('Total paid: ₦1,950,000');
    expect(payload).toContain('Inverter: 6 kVA — Deye');
    expect(payload).toContain('Battery: 5.12 kWh');
    expect(payload).toContain('inverter.jpg (200 KB)');
    expect(payload).toContain('panels.jpg (100 KB)');
    expect(payload).toContain('City: Lagos');
  });

  it('never shows the contact email in the payload when anonymous', () => {
    const payload = buildPayload(
      draftWith({ totalNGN: '100', anonymous: true, contact: 'someone@example.com' }),
    );
    expect(payload).not.toContain('someone@example.com');
    expect(payload).toContain('anonymous');
  });

  it('generates the WhatsApp link with the payload and the photo-attach note', () => {
    const d = draftWith({
      totalNGN: '1950000',
      photos: [{ name: 'a.jpg', size: 1000 }],
    });
    const url = whatsappLink(d);
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    const text = decodeURIComponent(url.slice('https://wa.me/?text='.length));
    expect(text).toContain('₦1,950,000');
    expect(text).toContain('attach');
    expect(text).toContain('a.jpg');
  });

  it('generates a mailto link carrying the same payload', () => {
    const d = draftWith({ totalNGN: '1950000' });
    const url = mailtoLink(d);
    expect(url.startsWith('mailto:?subject=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('₦1,950,000');
  });

  it('submitBuild is the single backend point: one call returns all three handoffs', () => {
    const handoff = submitBuild(draftWith({ totalNGN: '850000' }));
    expect(handoff.payload).toContain('₦850,000');
    expect(handoff.whatsappUrl).toContain('wa.me');
    expect(handoff.mailtoUrl).toContain('mailto:');
  });

  it('caps photos at 6', () => {
    expect(MAX_SUBMIT_PHOTOS).toBe(6);
  });
});
