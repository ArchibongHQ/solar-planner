import { describe, expect, it } from 'vitest';
import { runtimeHours } from './runtime';

describe('battery runtime table (usable energy only)', () => {
  it('lasts 20.5 / 8.2 / 4.1 h for a 5.12 kWh lithium battery', () => {
    // Usable 5.12 x 0.8 = 4.096 kWh: 4.096/0.2 = 20.5 h at 200 W.
    expect(runtimeHours(5.12, 'lithium')).toEqual({ at200W: 20.5, at500W: 8.2, at1000W: 4.1 });
    expect(runtimeHours(5.12)).toEqual({ at200W: 20.5, at500W: 8.2, at1000W: 4.1 });
  });

  it('a tubular battery of the same nameplate lasts fewer hours', () => {
    // Usable 11.5 x 0.5 = 5.75 kWh: 28.8 / 11.5 / 5.8 h.
    expect(runtimeHours(11.5, 'tubular')).toEqual({ at200W: 28.8, at500W: 11.5, at1000W: 5.8 });
    expect(runtimeHours(5.12, 'tubular')).toEqual({ at200W: 12.8, at500W: 5.1, at1000W: 2.6 });
  });

  it('returns zero hours for an empty battery', () => {
    expect(runtimeHours(0)).toEqual({ at200W: 0, at500W: 0, at1000W: 0 });
  });
});
