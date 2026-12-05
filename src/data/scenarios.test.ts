import { describe, expect, it } from 'vitest';
import scenariosData from './scenarios.json';
import appliancesData from './appliances.json';
import statesData from './states.json';

type ScenarioAppliance = { id: string; qty: number; hours?: number };
type Scenario = {
  id: string;
  kind: string;
  title: string;
  whoFor: string;
  state: string;
  appliances: ScenarioAppliance[];
  budgetNGN: number | null;
  methodology: string;
  envelopeKva?: number;
  note?: string;
};

const SCENARIOS = (scenariosData as { scenarios: Scenario[] }).scenarios;
const APPLIANCE_IDS = new Set(
  (appliancesData.appliances as { id: string }[]).map((a) => a.id),
);
const STATE_NAMES = new Set(
  (statesData.states as { name: string }[]).map((s) => s.name),
);

// The forbidden site name is built from parts, never written literally:
// a literal occurrence in this file would trip the same grep the test
// enforces on the shipped tree.
const FORBIDDEN_SITE = ['solar', 'pal'].join('');

describe('scenarios (19 installer personas as planner pre-fills)', () => {
  it('has 19 scenarios, one per persona page, with unique ids', () => {
    expect(SCENARIOS.length).toBe(19);
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(19);
  });

  it('every scenario has title, whoFor, state and a methodology note', () => {
    for (const s of SCENARIOS) {
      expect(s.title.trim().length, `${s.id} title`).toBeGreaterThan(0);
      expect(s.whoFor.trim().length, `${s.id} whoFor`).toBeGreaterThan(0);
      expect(s.state.trim().length, `${s.id} state`).toBeGreaterThan(0);
      expect(s.methodology.trim().length, `${s.id} methodology`).toBeGreaterThan(20);
    }
  });

  it('every scenario methodology states our own basis: worst-month sun and the duty factor', () => {
    for (const s of SCENARIOS) {
      expect(s.methodology, `${s.id} worst-month basis`).toContain('worst month');
      expect(s.methodology, `${s.id} duty factor`).toContain('55 percent');
      expect(s.methodology, `${s.id} non-inverter duty`).toContain('80 percent');
    }
  });

  it('every scenario state is a state in states.json', () => {
    for (const s of SCENARIOS) {
      expect(STATE_NAMES.has(s.state), `${s.id} state ${s.state} is known`).toBe(true);
    }
  });

  it('every pre-fill appliance references an id in appliances.json', () => {
    for (const s of SCENARIOS) {
      expect(s.appliances.length, `${s.id} has a pre-fill load`).toBeGreaterThan(0);
      for (const a of s.appliances) {
        expect(APPLIANCE_IDS.has(a.id), `${s.id} references ${a.id}`).toBe(true);
        expect(a.qty, `${s.id} ${a.id} qty`).toBeGreaterThanOrEqual(1);
        if (a.hours !== undefined) {
          expect(a.hours, `${s.id} ${a.id} hours`).toBeGreaterThan(0);
          expect(a.hours, `${s.id} ${a.id} hours`).toBeLessThanOrEqual(24);
        }
      }
    }
  });

  it('no scenario carries a source URL or a citation', () => {
    const text = JSON.stringify(SCENARIOS);
    expect(text).not.toContain('http');
    expect(text.toLowerCase()).not.toContain(FORBIDDEN_SITE);
    for (const s of SCENARIOS) {
      expect(s, `${s.id} has no source field`).not.toHaveProperty('source');
      expect(s, `${s.id} has no sourceUrl field`).not.toHaveProperty('sourceUrl');
    }
  });

  it('budgetNGN is a positive number wherever the persona page stated a total', () => {
    for (const s of SCENARIOS) {
      expect(s.budgetNGN, `${s.id} budget`).not.toBeNull();
      expect(s.budgetNGN!, `${s.id} budget is positive`).toBeGreaterThan(0);
    }
  });

  it('kVA-envelope scenarios carry the envelope size', () => {
    const envelopes = SCENARIOS.filter((s) => s.kind === 'kva-envelope');
    expect(envelopes.map((s) => s.id).sort()).toEqual([
      'what-3kva-can-power',
      'what-5kva-can-power',
      'what-7-5kva-can-power',
    ]);
    for (const s of envelopes) {
      expect(s.envelopeKva, `${s.id} envelope`).toBeGreaterThan(0);
      expect(s.note, `${s.id} envelope note`).toContain('Envelope guide');
    }
  });

  it('the battery-comparison scenario carries the DoD note', () => {
    const s = SCENARIOS.find((x) => x.id === 'tubular-vs-lithium')!;
    expect(s.kind).toBe('battery-comparison');
    expect(s.note).toContain('50 percent');
    expect(s.note).toContain('80 percent');
    expect(s.note).toContain('year 4');
  });

  it('the content scenarios carry their model notes, not a headline number', () => {
    const payback = SCENARIOS.find((x) => x.id === 'payback-vs-generator')!;
    expect(payback.kind).toBe('content');
    expect(payback.note).toContain('visible assumptions');
    expect(payback.note).not.toContain('about 1 yr');
    const rainy = SCENARIOS.find((x) => x.id === 'rainy-season-south-south')!;
    expect(rainy.kind).toBe('content');
    expect(rainy.note).toContain('worst month');
  });

  it('the business personas adapt only where the load fits the catalogue', () => {
    // Shop, barber shop and hair salon: every pre-fill item is a
    // catalogue id (checked above) and the loads are daytime
    // lights/fans/cold storage, which the planner models.
    for (const id of ['small-shop-lagos', 'barber-shop-aba', 'hair-salon-lagos']) {
      const s = SCENARIOS.find((x) => x.id === id)!;
      expect(s.appliances.length).toBeGreaterThan(0);
    }
  });
});
