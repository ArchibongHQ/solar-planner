import { describe, expect, it } from 'vitest';
import {
  allowedWindowsFor,
  applySchedule,
  canPair,
  DEFAULT_WHEN,
  PRESET_HOURS,
  PRESET_STEPS,
  presetItems,
  presetSchedule,
  removeItemFromSchedule,
  scheduleHours,
  scheduleNightKwh,
  sequentialPeakW,
  stepWindowAllowed,
  WHEN_REASON,
  whenOptionsFor,
  type Schedule,
  type WhenChoice,
} from './schedule';
import { calcLoad, lineKwh, type ApplianceSelection } from './sizing';
import appliancesData from '../data/appliances.json';

type Lib = {
  id: string;
  name: string;
  watts: number;
  hours: number | null;
  kwhPerDay: number | null;
  surgeWatts: number;
  isAC: boolean;
  isBigAC: boolean;
  minTier: number;
};
const LIB = new Map(
  (appliancesData.appliances as Lib[]).map((a) => [a.id, a]),
);

function sel(id: string, hours?: number, qty = 1): ApplianceSelection {
  const a = LIB.get(id)!;
  return {
    id,
    name: a.name,
    watts: a.watts,
    qty,
    hoursPerDay: a.kwhPerDay != null ? null : (hours ?? a.hours),
    kwhPerDay: a.kwhPerDay,
    surgeWatts: a.surgeWatts,
    isAC: a.isAC,
    isBigAC: a.isBigAC,
    minTier: a.minTier,
  };
}

/** the user's preset, with the preset hours, plus the everyday baseline. */
function presetLoad(): ApplianceSelection[] {
  const items = presetItems().map(({ id, hours }) => sel(id, hours || undefined));
  return [
    ...items,
    sel('bulb', 6, 8),
    sel('fan', 10, 3),
    sel('tv', 6),
    sel('fridge'),
    sel('freezer-small'),
  ];
}

const NO_WHEN: Record<string, WhenChoice> = {};

describe('sequentialPeakW', () => {
  it('is the baseline plus the largest single step, never the sum', () => {
    const items = presetLoad();
    const load = calcLoad(items);
    const schedule = presetSchedule();
    const peak = sequentialPeakW(items, schedule);
    // Baseline: everyday loads (8×10 + 3×75 + 80 + fridge 150 + freezer
    // 120 = 655 W). Largest step: cooker + blender = 2,000 + 400 =
    // 2,400 W. Simultaneous peak would be 655 + 6,710 = 7,365 W.
    expect(peak).toBe(655 + 2400);
    expect(load.peakW).toBeGreaterThan(peak);
  });

  it('falls back to the simultaneous peak with the schedule off', () => {
    const items = presetLoad();
    expect(sequentialPeakW(items, { enabled: false, steps: [] })).toBe(
      calcLoad(items).peakW,
    );
  });
});

describe('schedule energy', () => {
  it('energy is the sum of the step energies — unchanged by sequencing', () => {
    const items = presetLoad();
    const schedule = presetSchedule();
    const stepEnergy = schedule.steps.reduce(
      (s, step) =>
        s +
        step.items.reduce((t, id) => {
          const a = items.find((x) => x.id === id);
          return t + (a ? lineKwh(a) : 0);
        }, 0),
      0,
    );
    const scheduledEnergy = items
      .filter((a) => schedule.steps.some((s) => s.items.includes(a.id)))
      .reduce((s, a) => s + lineKwh(a), 0);
    expect(stepEnergy).toBeCloseTo(scheduledEnergy, 6);
  });

  it('night energy counts only the night-window steps', () => {
    const items = presetLoad();
    const schedule = presetSchedule();
    // Global night share 0.5. The fan (12 h × 60 W = 0.72 kWh) is the
    // only night step; the solar steps count 0 at night; the everyday
    // baseline counts at the global 0.5.
    const night = scheduleNightKwh(items, schedule, NO_WHEN, 0.5);
    const baseline = items
      .filter((a) => !schedule.steps.some((s) => s.items.includes(a.id)))
      .reduce((s, a) => s + lineKwh(a), 0);
    const fan = items.find((a) => a.id === 'standfan')!;
    expect(night).toBeCloseTo(baseline * 0.5 + lineKwh(fan), 6);
  });

  it('a solar-only microwave uses no battery at night, even without a schedule', () => {
    const items = [sel('micro', 0.5), sel('bulb', 6, 8)];
    const night = scheduleNightKwh(items, { enabled: false, steps: [] }, NO_WHEN, 0.5);
    // Microwave 0.6 kWh at night 0; bulbs 0.48 kWh at night 0.5.
    expect(night).toBeCloseTo(0.24, 6);
  });
});

describe('applySchedule', () => {
  it('rewrites peak and surge, keeps the largest single start-up extra', () => {
    const items = presetLoad();
    const load = calcLoad(items);
    const out = applySchedule(load, presetSchedule(), NO_WHEN, 0.5);
    expect(out.peakW).toBe(655 + 2400);
    // Largest single start-up extra: pump 2,250 − 750 = 1,500 W
    // (AC 2,500 − 1,100 = 1,400 W; wash-top 1,200 − 500 = 700 W).
    expect(out.extraSurgeW).toBe(1500);
    expect(out.surgeW).toBe(655 + 2400 + 1500);
    expect(out.sequentialPeakW).toBe(655 + 2400);
    expect(out.dailyKwh).toBe(load.dailyKwh);
  });

  it('returns the load unchanged when the schedule is off and no WHEN differs', () => {
    const items = [sel('bulb', 6, 8), sel('fan', 10, 3)];
    const load = calcLoad(items);
    expect(applySchedule(load, { enabled: false, steps: [] }, NO_WHEN, 0.5)).toBe(load);
  });
});

describe('scheduleHours', () => {
  it('is the sum of the step wall-clock hours', () => {
    const items = presetLoad();
    // 0.5 + 1 + 1 + max(1, 0.5) + 8 + 12 = 23.5 h of running, one after
    // the other — the schedule spans the whole day.
    expect(scheduleHours(items, presetSchedule())).toBeCloseTo(23.5, 6);
  });
});

describe('preset', () => {
  it('is the user’s example: iron → pump → wash-top → cooker+blend → AC 8h → fan night', () => {
    expect(PRESET_STEPS.map((s) => s.items.join('+'))).toEqual([
      'iron',
      'pump',
      'wash-top',
      'cooker+blend',
      'ac15',
      'standfan',
    ]);
    expect(PRESET_STEPS.map((s) => s.window)).toEqual([
      'solar',
      'solar',
      'solar',
      'solar',
      'solar',
      'night',
    ]);
    expect(PRESET_HOURS.ac15).toBe(8);
    expect(PRESET_HOURS.standfan).toBe(12);
    expect(presetItems().map((p) => p.id)).toEqual([
      'iron',
      'pump',
      'wash-top',
      'cooker',
      'blend',
      'ac15',
      'standfan',
    ]);
  });
});

describe('pairing rules', () => {
  it('allows the induction burner + blender pair, forbids the stacking pairs', () => {
    expect(canPair('cooker', 'blend')).toBe(true);
    expect(canPair('iron', 'pump')).toBe(true);
    expect(canPair('micro', 'ac15')).toBe(false);
    expect(canPair('kettle', 'ac1')).toBe(false);
    expect(canPair('airfryer', 'ac2')).toBe(false);
    expect(canPair('wash-top', 'ac15')).toBe(false);
    expect(canPair('micro', 'micro')).toBe(false);
  });

  it('never pairs the 2,000 W steam iron with another heavy item', () => {
    // At 2,000 W the steam iron leaves 200 W of headroom under the
    // 2,200 W ceiling — no other heavy item fits beside it.
    expect(canPair('steamiron', 'micro')).toBe(false);
    expect(canPair('steamiron', 'kettle')).toBe(false);
    expect(canPair('steamiron', 'ac15')).toBe(false);
    expect(canPair('steamiron', 'blend')).toBe(false);
  });
});

describe('whenOptionsFor', () => {
  it('gives air conditioners solar hours and daytime only — no night eco', () => {
    expect(whenOptionsFor('ac1')).toEqual(['solar', 'day']);
    expect(whenOptionsFor('ac15')).toEqual(['solar', 'day']);
    expect(whenOptionsFor('ac2')).toEqual(['solar', 'day']);
    expect(whenOptionsFor('micro')).toEqual(['solar', 'day', 'anytime', 'night-eco']);
    expect(whenOptionsFor('iron')).toEqual(['solar', 'day', 'anytime', 'night-eco']);
  });

  it('gives non-inverter ACs the same solar-hours-and-daytime-only options', () => {
    expect(whenOptionsFor('ac1nv')).toEqual(['solar', 'day']);
    expect(whenOptionsFor('ac15nv')).toEqual(['solar', 'day']);
    expect(whenOptionsFor('ac2nv')).toEqual(['solar', 'day']);
    expect(whenOptionsFor('aircooler')).toEqual(['solar', 'day', 'anytime', 'night-eco']);
  });
});

describe('Lagos pass: new heavy loads (4 Dec 2026)', () => {
  it('forbids pairing a non-inverter AC with a heavy item, like the inverter ACs', () => {
    expect(canPair('micro', 'ac15nv')).toBe(false);
    expect(canPair('kettle', 'ac1nv')).toBe(false);
    expect(canPair('airfryer', 'ac2nv')).toBe(false);
    expect(canPair('wash-top', 'ac15nv')).toBe(false);
  });

  it('defaults the big new cooking loads to solar hours and the short daytime loads to day', () => {
    expect(DEFAULT_WHEN.ricecooker).toBe('solar');
    expect(DEFAULT_WHEN.pressurecooker).toBe('solar');
    expect(DEFAULT_WHEN.hotplate).toBe('solar');
    expect(DEFAULT_WHEN.fufu).toBe('solar');
    expect(DEFAULT_WHEN.steamiron).toBe('day');
    expect(DEFAULT_WHEN.vacuum).toBe('day');
    expect(DEFAULT_WHEN.ac1nv).toBe('solar');
    expect(DEFAULT_WHEN.ac15nv).toBe('solar');
    expect(DEFAULT_WHEN.ac2nv).toBe('solar');
  });

  it('gives every new schedulable item a recommended reason', () => {
    const ids = [
      'ricecooker', 'toaster', 'sandwich', 'pressurecooker', 'foodproc',
      'juicer', 'hotplate', 'grinder', 'coffee', 'slowcooker', 'fufu',
      'standmixer', 'steamiron', 'vacuum', 'ac1nv', 'ac15nv', 'ac2nv',
      'aircooler',
    ];
    for (const id of ids) {
      expect(WHEN_REASON[id], `${id} has a WHEN reason`).toBeTruthy();
    }
  });

  it('a non-inverter AC step peaks at its running watts plus its hard start-up surge', () => {
    const items = [sel('ac15nv', 6), sel('bulb', 6, 8)];
    const load = calcLoad(items);
    const schedule: Schedule = {
      enabled: true,
      steps: [{ id: 'step-1', items: ['ac15nv'], window: 'solar' }],
    };
    const out = applySchedule(load, schedule, NO_WHEN, 0.5);
    // Baseline bulbs 80 W + largest step 1,200 W; surge extra is
    // 4,000 − 1,200 = 2,800 W (a fixed-speed compressor starts hard).
    expect(out.peakW).toBe(80 + 1200);
    expect(out.surgeW).toBe(80 + 1200 + 2800);
    expect(out.nightKwh).toBeCloseTo(0.48 * 0.5, 6);
  });
});

describe('allowedWindowsFor', () => {
  it('gives air conditioners solar hours only — no evening, no night', () => {
    for (const id of ['ac1', 'ac15', 'ac2', 'ac1nv', 'ac15nv', 'ac2nv']) {
      expect(allowedWindowsFor(id)).toEqual(['solar']);
    }
  });

  it('gives solar-only items solar hours only, daytime items the evening shoulder too', () => {
    expect(allowedWindowsFor('micro')).toEqual(['solar']);
    expect(allowedWindowsFor('kettle')).toEqual(['solar']);
    expect(allowedWindowsFor('ricecooker')).toEqual(['solar']);
    expect(allowedWindowsFor('iron')).toEqual(['solar', 'evening']);
    expect(allowedWindowsFor('pump')).toEqual(['solar', 'evening']);
  });

  it('gives anytime items every window and night-eco items evening and night', () => {
    expect(allowedWindowsFor('standfan')).toEqual(['solar', 'evening', 'night']);
    expect(allowedWindowsFor('cooker')).toEqual(['solar', 'evening', 'night']);
    expect(allowedWindowsFor('ev')).toEqual(['solar', 'evening']);
  });

  it('follows the guide default, not a WHEN override, so a preset step always round-trips', () => {
    // A user may override iron to night-eco in the picker after
    // applying the preset; the preset's solar iron step must survive
    // a share link, so the override does not shrink the windows.
    expect(allowedWindowsFor('iron')).toEqual(['solar', 'evening']);
    expect(allowedWindowsFor('micro')).toEqual(['solar']);
  });

  it('stepWindowAllowed rejects an AC night step and accepts the preset', () => {
    expect(stepWindowAllowed({ items: ['ac15'], window: 'night' })).toBe(false);
    expect(stepWindowAllowed({ items: ['ac15'], window: 'evening' })).toBe(false);
    expect(stepWindowAllowed({ items: ['ac15'], window: 'solar' })).toBe(true);
    expect(stepWindowAllowed({ items: ['micro'], window: 'night' })).toBe(false);
    expect(stepWindowAllowed({ items: ['cooker', 'blend'], window: 'solar' })).toBe(true);
    for (const step of PRESET_STEPS) {
      expect(stepWindowAllowed(step)).toBe(true);
    }
  });
});

describe('scheduleNightKwh windows', () => {
  it('an evening step counts half its energy at night', () => {
    const items = [sel('iron', 0.5), sel('bulb', 6, 8)];
    const schedule: Schedule = {
      enabled: true,
      steps: [{ id: 'step-1', items: ['iron'], window: 'evening' }],
    };
    // Iron 0.5 kWh × 0.5 = 0.25; bulbs 0.48 kWh × 0.5 = 0.24.
    expect(scheduleNightKwh(items, schedule, NO_WHEN, 0.5)).toBeCloseTo(0.49, 6);
  });
});

describe('removeItemFromSchedule (finding A2)', () => {
  const schedule: Schedule = {
    enabled: true,
    steps: [
      { id: 'step-1', items: ['iron'], window: 'solar' },
      { id: 'step-2', items: ['cooker', 'blend'], window: 'solar' },
      { id: 'step-3', items: ['standfan'], window: 'night' },
    ],
  };

  it('removes the item from its step and leaves the rest', () => {
    const out = removeItemFromSchedule(schedule, 'blend');
    expect(out.steps.map((s) => s.items.join('+'))).toEqual([
      'iron',
      'cooker',
      'standfan',
    ]);
    expect(out.steps.map((s) => s.id)).toEqual(['step-1', 'step-2', 'step-3']);
    expect(out.enabled).toBe(true);
  });

  it('drops a step that loses its last item and renumbers', () => {
    const out = removeItemFromSchedule(schedule, 'iron');
    expect(out.steps.map((s) => s.items.join('+'))).toEqual(['cooker+blend', 'standfan']);
    expect(out.steps.map((s) => s.id)).toEqual(['step-1', 'step-2']);
  });

  it('leaves the schedule untouched for an unknown id', () => {
    expect(removeItemFromSchedule(schedule, 'nope')).toEqual(schedule);
  });
});
