import { describe, expect, it } from 'vitest';
import appliancesData from './appliances.json';

type Lib = {
  id: string;
  group: string;
  name: string;
  watts: number;
  hours: number | null;
  kwhPerDay: number | null;
  surgeWatts: number;
  isAC: boolean;
  isBigAC: boolean;
  minTier: number;
  note: string;
  on: boolean;
  qty: number;
};
const APPLIANCES = appliancesData.appliances as Lib[];
const byId = new Map(APPLIANCES.map((a) => [a.id, a]));

/** The 29 items from the Lagos family-home research (4 Dec 2026). */
const NEW_IDS = [
  'ricecooker', 'toaster', 'sandwich', 'pressurecooker', 'foodproc',
  'juicer', 'hotplate', 'grinder', 'coffee', 'slowcooker', 'fufu',
  'standmixer', 'ac1nv', 'ac15nv', 'ac2nv', 'aircooler', 'steamiron',
  'vacuum', 'rechfan', 'rechlamp', 'radio', 'console', 'hairdryer',
  'clipper', 'mozzie', 'fence', 'sewing', 'projector', 'ups',
];

describe('Lagos family-home catalogue (4 Dec 2026)', () => {
  it('has 65 appliances: the 36 from before plus the 29 researched items', () => {
    expect(APPLIANCES.length).toBe(65);
    expect(NEW_IDS.length).toBe(29);
  });

  it('adds all 29 researched items, none on by default', () => {
    for (const id of NEW_IDS) {
      const a = byId.get(id);
      expect(a, `${id} is in the catalogue`).toBeDefined();
      expect(a!.on, `${id} defaults off`).toBe(false);
    }
  });

  it('corrects the water dispenser to 500 W (the 100 W figure was the compressor only)', () => {
    const a = byId.get('dispenser')!;
    expect(a.watts).toBe(500);
    expect(a.note).toContain('100 W is the cooling compressor only');
    // The element cycles on a thermostat — 500 W is its draw when it
    // fires, not a continuous load: 2 h/day of duty (~1.0 kWh/day),
    // never 500 W × 8 h = 4.0 kWh/day of phantom energy.
    expect(a.hours).toBe(2);
    expect(a.note).toContain('thermostat');
    expect((a.watts * (a.hours ?? 0)) / 1000).toBeCloseTo(1.0, 6);
  });

  it('notes the printer is inkjet at 50 W and a laser at 300 W', () => {
    const a = byId.get('printer')!;
    expect(a.watts).toBe(50);
    expect(a.note).toContain('laser');
    expect(a.note).toContain('300 W');
  });

  it('records the 1.5 HP non-inverter surge disagreement without smoothing it over', () => {
    const a = byId.get('ac15nv')!;
    expect(a.watts).toBe(1200);
    expect(a.surgeWatts).toBe(4000);
    expect(a.note).toContain('3500–4500');
    expect(a.note).toContain('2000–2500');
    expect(a.note).toContain('3300–5600');
  });

  it('records the vacuum cleaner wattage disagreement', () => {
    const a = byId.get('vacuum')!;
    expect(a.watts).toBe(1200);
    expect(a.note).toContain('1600 W');
    expect(a.note).toContain('600 W');
  });

  it('marks every estimated surge as an estimate in the note', () => {
    for (const id of ['foodproc', 'juicer', 'grinder', 'standmixer', 'aircooler', 'vacuum']) {
      const a = byId.get(id)!;
      expect(a.surgeWatts, `${id} has a surge`).toBeGreaterThan(0);
      expect(a.note, `${id} surge is flagged as an estimate`).toContain('estimate');
    }
  });

  it('treats the UPS as pass-through only: no load of its own, charging draw not counted', () => {
    const a = byId.get('ups')!;
    expect(a.watts).toBe(0);
    expect(a.surgeWatts).toBe(0);
    expect(a.note).toContain('Pass-through only');
    expect(a.note).toContain('not verified');
    expect(a.note).toContain('390 W');
  });

  it('flags the non-inverter ACs as ACs, with only the 2 HP as big', () => {
    for (const id of ['ac1nv', 'ac15nv', 'ac2nv']) {
      expect(byId.get(id)!.isAC, `${id} is an AC`).toBe(true);
    }
    expect(byId.get('ac2nv')!.isBigAC).toBe(true);
    expect(byId.get('ac1nv')!.isBigAC).toBe(false);
    expect(byId.get('ac15nv')!.isBigAC).toBe(false);
    // The evaporative air cooler is cooling, not a compressor AC.
    expect(byId.get('aircooler')!.isAC).toBe(false);
  });

  it('puts the steam iron in Heavy loads next to the pressing iron, not in Kitchen', () => {
    const a = byId.get('steamiron')!;
    expect(a.group).toBe('Heavy loads');
    expect(a.watts).toBe(2000);
    const ironIdx = APPLIANCES.findIndex((x) => x.id === 'iron');
    const steamIdx = APPLIANCES.findIndex((x) => x.id === 'steamiron');
    expect(steamIdx).toBe(ironIdx + 1);
  });

  it('does not add the items the research rejected or could not verify', () => {
    for (const id of ['aquarium', 'mosquito-net', 'tablet', 'dishwasher', 'dryer', 'blanket', 'deepfryer']) {
      expect(byId.has(id), `${id} must not be in the catalogue`).toBe(false);
    }
    const names = APPLIANCES.map((a) => a.name.toLowerCase()).join(' | ');
    expect(names).not.toContain('aquarium');
    expect(names).not.toContain('mosquito net');
    expect(names).not.toContain('dishwasher');
    expect(names).not.toContain('deep fryer');
  });

  it('every appliance has a unique id and a group the picker renders', () => {
    expect(new Set(APPLIANCES.map((a) => a.id)).size).toBe(APPLIANCES.length);
    for (const a of APPLIANCES) {
      expect(['Everyday', 'Work', 'Kitchen', 'Heavy loads', 'Cooling']).toContain(a.group);
    }
  });
});
