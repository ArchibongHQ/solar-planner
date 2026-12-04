// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { buildReportHtml, escapeHtml } from './report';
import { calcLoad, type SystemSpec } from '../engine/sizing';
import { defaultState } from './planner';

/** A hostile custom appliance name, as a share link could carry it. */
const HOSTILE_NAME = '<img src=x onerror=alert(1)>';

describe('report HTML escaping (finding 1)', () => {
  it('escapes the five HTML-special characters', () => {
    expect(escapeHtml('<a href="x">&\'')).toBe(
      '&lt;a href=&quot;x&quot;&gt;&amp;&#39;',
    );
  });

  it('never lets a hostile appliance name break out of the report', () => {
    const load = calcLoad([
      {
        id: 'own1',
        name: HOSTILE_NAME,
        watts: 100,
        qty: 1,
        hoursPerDay: 2,
        kwhPerDay: null,
        surgeWatts: 0,
      },
    ]);
    const html = buildReportHtml(defaultState(), load, null, null, 1000);
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('escapes a hostile state and a hostile system blurb', () => {
    const hostileSystem = {
      name: '<script>alert(1)</script>',
      inverterKw: 3.3,
      batteryKwh: 5.1,
      pvKwp: 3.25,
      blurb: 'Nice system <script>alert(1)</script>',
    } as unknown as SystemSpec;
    const state = { ...defaultState(), state: '"><script>alert(1)</script>' };
    const load = calcLoad([]);
    const html = buildReportHtml(state, load, hostileSystem, 2880000, 0);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});

describe('schedule names are escaped exactly once (finding A6)', () => {
  it('does not double-escape a schedule step name with &', () => {
    const state = {
      ...defaultState(),
      custom: [
        {
          id: 'own1',
          name: 'A & B',
          watts: 100,
          qty: 1,
          hours: 2,
          motor: false,
          on: true,
        },
      ],
      schedule: {
        enabled: true,
        steps: [{ id: 'step-1', items: ['own1'], window: 'solar' as const }],
      },
    };
    const load = calcLoad([
      {
        id: 'own1',
        name: 'A & B',
        watts: 100,
        qty: 1,
        hoursPerDay: 2,
        kwhPerDay: null,
        surgeWatts: 0,
      },
    ]);
    const html = buildReportHtml(state, load, null, null, 1000);
    expect(html).toContain('A &amp; B');
    expect(html).not.toContain('A &amp;amp; B');
  });
});
