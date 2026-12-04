// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { APPLIANCES } from './planner';
import { allHelpIds, helpFor, mergedVariantHelpId } from './help';
import systemsData from '../data/systems.json';
import pricesData from '../data/prices.json';
import generatorsData from '../data/generators.json';

/** Component ids used directly in dashboards and sizing tables. */
const COMP_IDS = [
  'comp:panels',
  'comp:battery',
  'comp:inverter',
  'comp:surge',
  'comp:loads',
  'comp:grid',
  'comp:ev',
  'comp:bos',
  'comp:custom',
  // Itemised protection, cabling and earthing lines (src/engine/bos.ts).
  'comp:dc-spd',
  'comp:dc-breaker',
  'comp:battery-breaker',
  'comp:ac-spd',
  'comp:ac-mcb',
  'comp:earth',
  'comp:earth-wire',
  'comp:earth-busbar',
  'comp:combiner',
  'comp:cable-6mm',
  'comp:cable-pv',
  'comp:cable-battery',
  'comp:mc4',
  'comp:lugs',
  'comp:rails',
  'comp:meter',
  'comp:conduit',
  'comp:schedule',
  'comp:when-solar',
  'comp:when-day',
  'comp:when-anytime',
  'comp:when-night-eco',
  'comp:run-alone',
  'comp:generator-setup',
  'comp:generator-can',
  'comp:generator-wont',
  'comp:generator-scaleup',
];

const VARIANT_IDS = ['variant:lean', 'variant:balanced', 'variant:comfort'];

/** Words that must never appear in help text (other projects' names). */
const FORBIDDEN = ['Homelab', 'G.O.A.T.', 'ORACLE', 'kraken', 'bigbrovar', 'T5810'];

function assertComplete(id: string) {
  const c = helpFor(id);
  expect(c, `${id} has help`).not.toBeNull();
  for (const part of ['what', 'usedFor', 'rationale'] as const) {
    const text = c?.[part] ?? '';
    expect(text.trim().length, `${id} ${part} is non-empty`).toBeGreaterThan(20);
  }
  expect(c?.title.trim().length, `${id} title is non-empty`).toBeGreaterThan(0);
}

describe('help coverage', () => {
  it('every library appliance has complete help', () => {
    expect(APPLIANCES.length).toBeGreaterThan(0);
    for (const a of APPLIANCES) assertComplete(`appliance:${a.id}`);
  });

  it('every named system has complete help', () => {
    const systems = systemsData.systems as { id: string }[];
    expect(systems.length).toBeGreaterThan(0);
    for (const s of systems) assertComplete(`system:${s.id}`);
  });

  it('every priced part has complete help', () => {
    const prices = pricesData.prices as { id: string }[];
    expect(prices.length).toBeGreaterThan(0);
    for (const p of prices) assertComplete(`part:${p.id}`);
  });

  it('every solar generator level has complete help', () => {
    const generators = generatorsData.generators as { id: string }[];
    expect(generators.length).toBeGreaterThan(0);
    for (const g of generators) assertComplete(`gen:${g.id}`);
  });

  it('every generic component and build variant used in the UI has complete help', () => {
    for (const id of [...COMP_IDS, ...VARIANT_IDS]) assertComplete(id);
  });

  it('every help id is one of the known kinds', () => {
    for (const id of allHelpIds()) {
      expect(
        id.startsWith('appliance:') ||
          id.startsWith('system:') ||
          id.startsWith('part:') ||
          id.startsWith('comp:') ||
          id.startsWith('variant:') ||
          id.startsWith('gen:'),
        `${id} has a known prefix`,
      ).toBe(true);
    }
  });

  it('the comp/variant lists cover every comp:/variant: entry in the catalogue', () => {
    for (const id of allHelpIds()) {
      if (id.startsWith('comp:')) expect(COMP_IDS, `${id} is listed`).toContain(id);
      if (id.startsWith('variant:')) expect(VARIANT_IDS, `${id} is listed`).toContain(id);
    }
  });

  it('a merged right-sized build card shows the recommended variant’s help', () => {
    expect(mergedVariantHelpId(['lean', 'balanced'])).toBe('variant:balanced');
    expect(mergedVariantHelpId(['balanced'])).toBe('variant:balanced');
    expect(mergedVariantHelpId(['lean'])).toBe('variant:lean');
    expect(mergedVariantHelpId(['comfort'])).toBe('variant:comfort');
    expect(mergedVariantHelpId([])).toBe('variant:lean');
  });

  it('no help text references another project', () => {
    for (const id of allHelpIds()) {
      const c = helpFor(id);
      const text = `${c?.title} ${c?.what} ${c?.usedFor} ${c?.rationale}`;
      for (const word of FORBIDDEN) {
        expect(text, `${id} must not mention ${word}`).not.toContain(word);
      }
    }
  });

  it('unknown ids resolve to nothing (no button renders)', () => {
    expect(helpFor('appliance:nope')).toBeNull();
    expect(helpFor('part:missing')).toBeNull();
    expect(helpFor('')).toBeNull();
  });
});
