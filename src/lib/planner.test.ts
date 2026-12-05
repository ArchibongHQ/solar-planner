import { describe, expect, it } from 'vitest';
import { defaultState, selectionsOf, stateFromQuery, stateToQuery, validBrandId } from './planner';

describe('planner mapping — acKind and dcOnly reach the engine', () => {
  it('carries acKind from the catalogue into the engine selection', () => {
    const state = defaultState();
    state.sel['ac15'] = { on: true, qty: 1, hours: 6 };
    state.sel['ac15nv'] = { on: true, qty: 1, hours: 6 };
    const sels = selectionsOf(state);
    expect(sels.find((s) => s.id === 'ac15')?.acKind).toBe('inverter');
    expect(sels.find((s) => s.id === 'ac15nv')?.acKind).toBe('non-inverter');
  });

  it('carries dcOnly from the catalogue into the engine selection', () => {
    const state = defaultState();
    state.sel['dc-pump-1hp'] = { on: true, qty: 1, hours: 1 };
    const sels = selectionsOf(state);
    expect(sels.find((s) => s.id === 'dc-pump-1hp')?.dcOnly).toBe(true);
    // A non-DC item carries no dcOnly flag.
    expect(sels.find((s) => s.id === 'fridge')?.dcOnly).toBeUndefined();
  });

  it('custom appliances carry neither flag', () => {
    const state = defaultState();
    state.custom = [{ id: 'own1', name: 'Heater', watts: 1000, qty: 1, hours: 1, motor: false, on: true }];
    const sels = selectionsOf(state);
    expect(sels.find((s) => s.id === 'own1')?.acKind).toBeUndefined();
    expect(sels.find((s) => s.id === 'own1')?.dcOnly).toBeUndefined();
  });
});

describe('brand picks and basis in the share URL', () => {
  it('defaults to the recommended brands (Deye / Pylontech / Jinko) on branded retail', () => {
    const state = defaultState();
    expect(state.brands).toEqual({ inverter: 'deye', battery: 'pylontech', panel: 'jinko' });
    expect(state.basis).toBe('retail');
  });

  it('round-trips non-default brands and the installer basis through the URL', () => {
    const state = defaultState();
    state.brands = { inverter: 'growatt', battery: 'felicity', panel: 'longi' };
    state.basis = 'installer';
    const query = stateToQuery(state);
    expect(query).toContain('brand-inv=growatt');
    expect(query).toContain('brand-bat=felicity');
    expect(query).toContain('brand-pv=longi');
    expect(query).toContain('basis=installer');
    const back = stateFromQuery(query);
    expect(back.brands).toEqual({ inverter: 'growatt', battery: 'felicity', panel: 'longi' });
    expect(back.basis).toBe('installer');
  });

  it('omits the recommended defaults from the URL and restores them on read', () => {
    const state = defaultState();
    const query = stateToQuery(state);
    expect(query).not.toContain('brand-inv');
    expect(query).not.toContain('brand-bat');
    expect(query).not.toContain('brand-pv');
    expect(query).not.toContain('basis=');
    const back = stateFromQuery(query);
    expect(back.brands).toEqual({ inverter: 'deye', battery: 'pylontech', panel: 'jinko' });
    expect(back.basis).toBe('retail');
  });

  it('an unknown brand id in a share link falls back to the recommended default, never a crash', () => {
    const back = stateFromQuery('?brand-inv=no-such-brand&brand-bat=pylontech&brand-pv=jinko');
    expect(back.brands.inverter).toBe('deye');
    expect(back.brands.battery).toBe('pylontech');
    expect(validBrandId('inverter', 'no-such-brand')).toBe('deye');
    expect(validBrandId('battery', null)).toBe('pylontech');
  });

  it('a bad basis value in a share link falls back to branded retail', () => {
    expect(stateFromQuery('?basis=wholesale').basis).toBe('retail');
    expect(stateFromQuery('?basis=installer').basis).toBe('installer');
  });
});
