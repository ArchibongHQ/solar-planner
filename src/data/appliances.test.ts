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
  acKind?: string;
  dcOnly?: boolean;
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
  it('has 69 appliances: the 65 from before, minus wash and freezer, plus two wash entries, two freezer entries and two DC pumps', () => {
    expect(APPLIANCES.length).toBe(69);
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

  it('splits the washing machine into two pickable entries and removes the generic one', () => {
    expect(byId.has('wash'), 'generic wash is removed').toBe(false);
    const top = byId.get('wash-top')!;
    expect(top.name).toBe('Washing machine, top-load / twin-tub');
    expect(top.watts).toBe(500);
    expect(top.surgeWatts).toBe(1200);
    expect(top.hours).toBe(1);
    expect(top.group).toBe('Heavy loads');
    const front = byId.get('wash-front')!;
    expect(front.name).toBe('Washing machine, front-load (heater on)');
    expect(front.watts).toBe(2100);
    expect(front.surgeWatts).toBe(2100);
    expect(front.hours).toBe(1);
    expect(front.note).toContain('5 kVA');
    expect(front.note).toContain('500 W');
  });

  it('splits the chest freezer into small and medium/large and removes the generic one', () => {
    expect(byId.has('freezer'), 'generic freezer is removed').toBe(false);
    const small = byId.get('freezer-small')!;
    expect(small.watts).toBe(120);
    expect(small.surgeWatts).toBe(500);
    expect(small.kwhPerDay).toBe(0.78);
    const large = byId.get('freezer-large')!;
    expect(large.watts).toBe(150);
    expect(large.surgeWatts).toBe(600);
    expect(large.kwhPerDay).toBe(1.8);
  });

  it('corrects the 2 HP inverter AC to 1,700 W', () => {
    expect(byId.get('ac2')!.watts).toBe(1700);
    expect(byId.get('ac2')!.surgeWatts).toBe(3450);
  });

  it('flags every AC as inverter or non-inverter for the Phase 2 duty factor, and no other entry', () => {
    for (const id of ['ac1', 'ac15', 'ac2']) {
      expect(byId.get(id)!.acKind, `${id} is inverter`).toBe('inverter');
    }
    for (const id of ['ac1nv', 'ac15nv', 'ac2nv']) {
      expect(byId.get(id)!.acKind, `${id} is non-inverter`).toBe('non-inverter');
    }
    for (const a of APPLIANCES) {
      if (!['ac1', 'ac15', 'ac2', 'ac1nv', 'ac15nv', 'ac2nv'].includes(a.id)) {
        expect(a.acKind, `${a.id} has no acKind`).toBeUndefined();
      }
    }
  });

  it('adds two DC solar pumps flagged dcOnly, with no AC inrush surge', () => {
    const dc1 = byId.get('dc-pump-1hp')!;
    expect(dc1.watts).toBe(750);
    expect(dc1.surgeWatts).toBe(750);
    expect(dc1.hours).toBe(1);
    expect(dc1.dcOnly).toBe(true);
    expect(dc1.note).toContain('260,000');
    const dc2 = byId.get('dc-pump-2hp')!;
    expect(dc2.watts).toBe(1500);
    expect(dc2.surgeWatts).toBe(1500);
    expect(dc2.hours).toBe(1);
    expect(dc2.dcOnly).toBe(true);
    expect(dc2.note).toContain('310,000');
    for (const a of APPLIANCES) {
      if (!['dc-pump-1hp', 'dc-pump-2hp'].includes(a.id)) {
        expect(a.dcOnly, `${a.id} has no dcOnly`).toBeUndefined();
      }
    }
  });

  it('renames the pump to surface and adds the locked-rotor warning to both pumps', () => {
    const pump = byId.get('pump')!;
    expect(pump.name).toBe('Pumping machine, 1 HP (surface)');
    expect(pump.watts).toBe(750);
    expect(pump.note).toContain('10.1 kVA');
    expect(pump.note).toContain('locked-rotor');
    expect(pump.note).toContain('soft-start');
    const borehole = byId.get('borehole')!;
    expect(borehole.watts).toBe(1100);
    expect(borehole.note).toContain('12.2 kVA');
    expect(borehole.note).toContain('9.8 kVA');
    expect(borehole.note).toContain('locked-rotor');
  });

  it('labels the fridge, printer and EV charger so the rate is visible in the picker', () => {
    expect(byId.get('fridge')!.name).toBe('Fridge (single / double door, average)');
    expect(byId.get('printer')!.name).toBe('Printer (inkjet)');
    expect(byId.get('ev')!.name).toBe('EV charger, slow (10 A)');
    expect(byId.get('fridge')!.watts).toBe(150);
    expect(byId.get('printer')!.watts).toBe(50);
    expect(byId.get('ev')!.watts).toBe(2300);
  });
});
