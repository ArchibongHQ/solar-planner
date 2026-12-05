import { describe, expect, it } from 'vitest';
import {
  applyPresetSchedule,
  defaultState,
  nextOwnId,
  selectionsOf,
  shareQuery,
  stateFromQuery,
  stateToQuery,
  MAX_SHARE_URL_CHARS,
} from './planner';
import { calcLoad } from '../engine/sizing';
import { applySchedule, presetSchedule } from '../engine/schedule';

/** The approved link, exactly as the user shared it. */
const APPROVED_LINK =
  '?load=bulb:8:6,fan:3:10,tv:1:6,dec:1:12,lap:1:8,phone:3:3,fridge:1' +
  '&budget=5000000&state=FCT%2C%20Abuja&price=209.5&when=even';

describe('shareable URL', () => {
  it('parses the approved link to the reference load', () => {
    const state = stateFromQuery(APPROVED_LINK);
    expect(state.state).toBe('FCT, Abuja');
    expect(state.sunHours).toBe(4.1);
    expect(state.price).toBe(209.5);
    expect(state.when).toBe('even');
    expect(state.budget).toBe(5000000);
    const load = calcLoad(selectionsOf(state));
    expect(load.dailyKwh).toBeCloseTo(5.38, 2);
    expect(load.peakW).toBe(660);
    expect(load.surgeW).toBe(1110);
  });

  it('round-trips the default state through a URL', () => {
    const state = defaultState();
    const back = stateFromQuery('?' + stateToQuery(state));
    expect(back).toEqual(state);
  });

  it('round-trips a custom appliance', () => {
    const state = defaultState();
    state.custom.push({
      id: 'own1',
      name: 'Borehole pump',
      watts: 1100,
      qty: 1,
      hours: 1,
      motor: true,
      on: true,
    });
    const back = stateFromQuery('?' + stateToQuery(state));
    expect(back.custom).toHaveLength(1);
    expect(back.custom[0].name).toBe('Borehole pump');
    expect(back.custom[0].motor).toBe(true);
  });

  it('ignores unknown states and falls back to FCT defaults', () => {
    const state = stateFromQuery('?state=Nowhere&price=abc&when=even');
    expect(state.state).toBe('FCT, Abuja');
    expect(state.price).toBe(209.5);
  });

  it('round-trips a custom name containing ~', () => {
    const state = defaultState();
    state.custom.push({
      id: 'own1',
      name: 'Borehole ~ pump',
      watts: 1100,
      qty: 1,
      hours: 1,
      motor: true,
      on: true,
    });
    const back = stateFromQuery('?' + stateToQuery(state));
    expect(back.custom).toHaveLength(1);
    expect(back.custom[0].name).toBe('Borehole ~ pump');
  });

  it('round-trips a WHEN override and the preset schedule', () => {
    const state = applyPresetSchedule(defaultState());
    state.whenMap = { micro: 'day', iron: 'night-eco' };
    const back = stateFromQuery('?' + stateToQuery(state));
    expect(back.whenMap).toEqual({ micro: 'day', iron: 'night-eco' });
    expect(back.schedule.enabled).toBe(true);
    expect(back.schedule.steps.map((s) => s.items.join('+'))).toEqual([
      'iron',
      'pump',
      'wash-top',
      'cooker+blend',
      'ac15',
      'standfan',
    ]);
    expect(back.schedule.steps.map((s) => s.window)).toEqual([
      'solar',
      'solar',
      'solar',
      'solar',
      'solar',
      'night',
    ]);
    expect(back.sel.ac15.hours).toBe(8);
    expect(back.sel.standfan.hours).toBe(12);
  });

  it('the preset schedule changes the peak the sizing sees', () => {
    const state = applyPresetSchedule(defaultState());
    const load = applySchedule(
      calcLoad(selectionsOf(state)),
      state.schedule,
      state.whenMap,
      0.5,
    );
    // Sequential peak: the everyday baseline plus the largest step
    // (cooker + blender, 2,400 W) — far below the simultaneous peak.
    expect(load.peakW).toBeLessThan(calcLoad(selectionsOf(state)).peakW);
    expect(load.sequentialPeakW).toBe(load.peakW);
  });
});

describe('preset schedule', () => {
  it('switches on the preset items with the preset hours', () => {
    const state = applyPresetSchedule(defaultState());
    for (const id of ['iron', 'pump', 'wash-top', 'cooker', 'blend', 'ac15', 'standfan']) {
      expect(state.sel[id].on).toBe(true);
    }
    expect(state.sel.ac15.hours).toBe(8);
    expect(state.sel.standfan.hours).toBe(12);
    expect(state.sel.iron.hours).toBe(0.5);
    expect(state.schedule).toEqual(presetSchedule());
  });
});

describe('generator setup', () => {
  it('round-trips the generator setup choice', () => {
    const state = defaultState();
    state.setup = 'generator';
    state.generatorId = 'itel-power-tank-1000';
    const back = stateFromQuery('?' + stateToQuery(state));
    expect(back.setup).toBe('generator');
    expect(back.generatorId).toBe('itel-power-tank-1000');
  });

  it('an unpickable generator id from a link falls back to the smallest', () => {
    const back = stateFromQuery('?setup=generator&gen=anker-solix');
    expect(back.setup).toBe('generator');
    expect(back.generatorId).not.toBe('anker-solix');
    expect(back.generatorId).toBeTruthy();
  });
});

describe('hostile share links (findings 2 and 3)', () => {
  it('a lone % in own= is skipped, not a crash', () => {
    let state: ReturnType<typeof stateFromQuery> | null = null;
    expect(() => {
      state = stateFromQuery('?own=50%~1100~1~2~0~1');
    }).not.toThrow();
    expect(state!.custom).toHaveLength(0);
    expect(state!.state).toBe('FCT, Abuja');
    expect(state!.budget).toBe(5000000);
  });

  it('a bad escape in the load list does not throw', () => {
    expect(() => stateFromQuery('?load=bulb%')).not.toThrow();
    expect(() => stateFromQuery('?own=%E0%A4%A')).not.toThrow();
  });

  it('non-numeric hours fall back to the library default, never NaN', () => {
    const state = stateFromQuery('?load=bulb:8:abc');
    expect(state.sel.bulb.hours).toBe(6);
    const load = calcLoad(selectionsOf(state));
    expect(Number.isFinite(load.dailyKwh)).toBe(true);
  });

  it('negative and over-long hours are clamped to 0–24', () => {
    expect(stateFromQuery('?load=bulb:8:-3').sel.bulb.hours).toBe(0);
    expect(stateFromQuery('?load=bulb:8:100').sel.bulb.hours).toBe(24);
    expect(stateFromQuery('?load=bulb:8:25').sel.bulb.hours).toBe(24);
  });

  it('custom appliances with unusable watts are dropped', () => {
    expect(stateFromQuery('?own=Bad~0~1~2~0~1').custom).toHaveLength(0);
    expect(stateFromQuery('?own=Bad~-50~1~2~0~1').custom).toHaveLength(0);
    expect(stateFromQuery('?own=Bad~abc~1~2~0~1').custom).toHaveLength(0);
  });

  it('sun hours of 0 or outside 2–8 fall back to the state default', () => {
    expect(stateFromQuery('?sun=0').sunHours).toBe(4.1);
    expect(stateFromQuery('?sun=-1').sunHours).toBe(4.1);
    expect(stateFromQuery('?sun=99').sunHours).toBe(4.1);
    const ok = stateFromQuery('?sun=5.5');
    expect(ok.sunHours).toBe(5.5);
    expect(ok.sunEdited).toBe(true);
  });

  it('no hostile query produces NaN in the load or the money', () => {
    const hostile = [
      '?load=bulb:8:abc',
      '?load=bulb:8:-3,fan:3:100',
      '?own=Bad~0~1~2~0~1',
      '?sun=0&price=-5&budget=abc',
      '?load=fridge:1&sun=0',
    ];
    for (const q of hostile) {
      const state = stateFromQuery(q);
      const load = calcLoad(selectionsOf(state));
      expect(Number.isFinite(load.dailyKwh)).toBe(true);
      expect(Number.isFinite(load.peakW)).toBe(true);
      expect(Number.isFinite(load.dailyKwh * 30 * state.price)).toBe(true);
    }
  });

  it('a forbidden pair and an unknown step item are dropped from the schedule', () => {
    const state = stateFromQuery(
      '?load=iron:1:0.5,micro:1:0.5,ac15:1:6&sched=1&steps=micro+ac15:solar,iron:solar,unknown:solar',
    );
    // micro+ac15 is a forbidden pair (never stack AC + microwave);
    // `unknown` is not an appliance. Only the iron step survives.
    expect(state.schedule.enabled).toBe(true);
    expect(state.schedule.steps.map((s) => s.items.join('+'))).toEqual(['iron']);
  });

  it('an AC can never take night-eco from a link', () => {
    const state = stateFromQuery('?when2=ac15:night-eco,iron:night-eco');
    expect(state.whenMap.ac15).toBeUndefined();
    expect(state.whenMap.iron).toBe('night-eco');
  });

  it('an AC step can never take the evening or night window from a link', () => {
    const state = stateFromQuery(
      '?load=ac15:1:6,iron:1:0.5&sched=1&steps=ac15:night,ac15:evening,iron:evening',
    );
    // Both AC steps are dropped (solar hours only); the iron step in
    // the evening shoulder survives.
    expect(state.schedule.enabled).toBe(true);
    expect(state.schedule.steps.map((s) => s.items.join('+'))).toEqual(['iron']);
    expect(state.schedule.steps[0].window).toBe('evening');
  });

  it('a solar-only item can never take a night step from a link', () => {
    const state = stateFromQuery(
      '?load=micro:1:0.5,iron:1:0.5&sched=1&steps=micro:night,iron:solar',
    );
    expect(state.schedule.steps.map((s) => s.items.join('+'))).toEqual(['iron']);
  });

  it('a step for an appliance that is off is dropped', () => {
    const state = stateFromQuery('?sched=1&steps=iron:solar');
    expect(state.schedule.enabled).toBe(false);
    expect(state.schedule.steps).toEqual([]);
  });
});

describe('custom-appliance ids (finding A1)', () => {
  it('restores share-link customs as own1…ownN', () => {
    const state = stateFromQuery('?own=Alpha~100~1~2~0~1|Beta~200~1~3~0~1');
    expect(state.custom.map((c) => c.id)).toEqual(['own1', 'own2']);
  });

  it('nextOwnId is one past the highest id already in the state', () => {
    const state = stateFromQuery('?own=Alpha~100~1~2~0~1|Beta~200~1~3~0~1');
    expect(nextOwnId(state.custom)).toBe('own3');
    expect(nextOwnId([])).toBe('own1');
    // A gap still counts from the highest id, never reuses one.
    expect(
      nextOwnId([
        { id: 'own1', name: 'A', watts: 100, qty: 1, hours: 2, motor: false, on: true },
        { id: 'own3', name: 'C', watts: 100, qty: 1, hours: 2, motor: false, on: true },
      ]),
    ).toBe('own4');
  });
});

describe('shareable URL length cap (finding A5)', () => {
  it('returns the query for an ordinary state', () => {
    expect(shareQuery(defaultState())).toContain('budget=5000000');
  });

  it('returns null when the serialisation is over the cap', () => {
    const state = defaultState();
    state.custom = Array.from({ length: 40 }, (_, i) => ({
      id: `own${i + 1}`,
      name: 'A very long custom appliance name that keeps the link growing',
      watts: 100,
      qty: 1,
      hours: 2,
      motor: false,
      on: true,
    }));
    expect(stateToQuery(state).length).toBeGreaterThan(MAX_SHARE_URL_CHARS);
    expect(shareQuery(state)).toBeNull();
  });
});
