// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import SystemDashboard from './SystemDashboard';
import {
  calcLoad,
  peakForSystem,
  systemFits,
  type ApplianceSelection,
  type SystemSpec,
} from '../engine/sizing';
import { installedCost, type PriceMap } from '../engine/optimizer';
import { recommendBosMode, type BosInput } from '../engine/bos';
import systemsData from '../data/systems.json';
import pricesData from '../data/prices.json';

// Silence React's "not configured to support act(...)" warning in vitest.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SYSTEMS = systemsData.systems as unknown as SystemSpec[];
const PRICE_MAP: PriceMap = Object.fromEntries(
  pricesData.prices.map((p) => [p.id, { id: p.id, name: p.name, plain: p.plain, price: p.price }]),
);
const LARGE = SYSTEMS.find((s) => s.id === 'large')!;

/**
 * The reviewer's AC-heavy case: 5 × 1 HP ACs plus ~9 kW of other load.
 * Total peak is 13.5 kW, but with AC diversity Large only has to carry
 * 9 kW + its largest 4 ACs = 12.6 kW, so the verdict says Large fits.
 */
function acHeavyLoad(): ApplianceSelection[] {
  const ac: ApplianceSelection = {
    id: 'ac1',
    name: 'AC, 1 HP inverter',
    watts: 900,
    qty: 5,
    hoursPerDay: 6,
    kwhPerDay: null,
    surgeWatts: 2700,
    isAC: true,
    isBigAC: false,
    minTier: 3,
  };
  const cooker: ApplianceSelection = {
    id: 'cooker',
    name: 'Induction cooker',
    watts: 2000,
    qty: 3,
    hoursPerDay: 1,
    kwhPerDay: null,
    surgeWatts: 0,
    minTier: 3,
  };
  const heater: ApplianceSelection = {
    id: 'heater',
    name: 'Water heater',
    watts: 2000,
    qty: 1,
    hoursPerDay: 1.5,
    kwhPerDay: null,
    surgeWatts: 0,
    minTier: 3,
  };
  const iron: ApplianceSelection = {
    id: 'iron',
    name: 'Pressing iron',
    watts: 1000,
    qty: 1,
    hoursPerDay: 0.5,
    kwhPerDay: null,
    surgeWatts: 0,
    minTier: 2,
  };
  return [ac, cooker, heater, iron];
}

describe('SystemDashboard agrees with the verdict (finding 5)', () => {
  let root: Root | null = null;
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    container.remove();
    document.body.innerHTML = '';
  });

  it('Large fits the AC-heavy load by the engine', () => {
    const load = calcLoad(acHeavyLoad());
    expect(load.peakW).toBe(13500);
    expect(peakForSystem(load, LARGE.acAtOnce)).toBe(12600);
    expect(systemFits(load, LARGE, 4.1, 0.5).fits).toBe(true);
  });

  it('the dashboard Inverter row shows the diversity peak and passes', async () => {
    const load = calcLoad(acHeavyLoad());
    // SystemDashboard takes the protection choice as a prop (the App
    // passes the recommended mode); the test does the same, so the
    // component under test is never rendered with an undefined choice.
    const bosInput: BosInput = {
      kind: LARGE.kind === 'built' ? 'built' : 'kit',
      panels: LARGE.panels,
      batteryKwh: LARGE.batteryKwh,
      batteryVoltageV: LARGE.batteryVoltageV ?? null,
      inverterKw: LARGE.inverterKw,
      continuousW: LARGE.continuousW,
    };
    const priceNumbers: Record<string, number> = Object.fromEntries(
      Object.entries(PRICE_MAP).map(([k, v]) => [k, v.price]),
    );
    await act(async () => {
      root?.render(
        <SystemDashboard
          system={LARGE}
          systems={SYSTEMS}
          load={load}
          sunHours={4.1}
          nightShare={0.5}
          prices={PRICE_MAP}
          installed={installedCost(LARGE, PRICE_MAP)}
          bosChoice={{
            mode: recommendBosMode(bosInput, priceNumbers).mode,
            selection: {},
          }}
          onBosChange={() => {}}
          onSelectSystem={() => {}}
        />,
      );
    });
    const text = container.textContent ?? '';
    expect(text).toContain('(fits)');
    // Diversity peak 12.6 kW / 0.8 = 15.8 kW — not the total-peak 16.9 kW.
    expect(text).toContain('15.8 kW');
    expect(text).not.toContain('16.9 kW');
    expect(text).not.toContain('✗ Short');
  });
});
