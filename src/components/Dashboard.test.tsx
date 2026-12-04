// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import Dashboard from './Dashboard';
import { calcLoad, type SystemSpec } from '../engine/sizing';
import { defaultState, selectionsOf } from '../lib/planner';
import systemsData from '../data/systems.json';
import pricesData from '../data/prices.json';
import type { PriceMap } from '../engine/optimizer';

// Silence React's "not configured to support act(...)" warning in vitest.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SYSTEMS = systemsData.systems as unknown as SystemSpec[];
const PRICE_MAP: PriceMap = Object.fromEntries(
  pricesData.prices.map((p) => [p.id, { id: p.id, name: p.name, plain: p.plain, price: p.price }]),
);
const load = calcLoad(selectionsOf(defaultState()));
const msmall = SYSTEMS.find((s) => s.id === 'msmall')!;

function renderDashboard() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  return { container, root };
}

describe('Dashboard tab', () => {
  let root: Root | null = null;
  let container: HTMLDivElement;

  beforeEach(() => {
    ({ container, root } = renderDashboard());
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    container.remove();
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  async function mount() {
    await act(async () => {
      root?.render(
        <Dashboard
          load={load}
          system={msmall}
          sunHours={4.1}
          nightShare={0.5}
          price={209.5}
          prices={PRICE_MAP}
          outOfScope={false}
        />,
      );
    });
  }

  it('shows the honest label and all six cards', async () => {
    await mount();
    const text = container.textContent ?? '';
    expect(text).toContain('Simulated day — modelled from your plan, not measured from hardware.');
    for (const card of ['Solar panels', 'Battery', 'Inverters', 'Loads', 'Grid', 'EV charger']) {
      expect(text).toContain(card);
    }
    expect(text).toContain('Not installed — no EV charger in your load'); // no EV charger in the load
    expect(text).toContain('Grid limit');
    expect(text).toContain('Left today');
    expect(text).toContain('Tomorrow');
    // No micro-inverter card is faked: the Inverters card says so.
    expect(text).toContain('no micro-inverters');
    // Battery voltage for the 24 V Medium small system, and SOC bar.
    expect(text).toContain('24 V nominal');
    expect(container.querySelector('[role="progressbar"]')).not.toBeNull();
  });

  it('plays the day: 1 second advances the clock 10 simulated minutes', async () => {
    vi.useFakeTimers();
    await mount();
    const play = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Play the day'),
    );
    expect(play).toBeDefined();
    expect(container.textContent).toContain('12:00');
    await act(async () => {
      play?.click();
    });
    expect(container.textContent).toContain('Pause');
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(container.textContent).toContain('12:10');
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(container.textContent).toContain('12:30');
  });

  it('scrubs to midnight with the range input', async () => {
    await mount();
    const slider = container.querySelector('input[type="range"]') as HTMLInputElement;
    expect(slider).not.toBeNull();
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value',
    )!.set!;
    await act(async () => {
      setter.call(slider, '0');
      slider.dispatchEvent(new window.Event('input', { bubbles: true }));
      slider.dispatchEvent(new window.Event('change', { bubbles: true }));
    });
    expect(container.textContent).toContain('00:00');
  });

  it('shows the Power chart and Energy totals in their sub-views', async () => {
    await mount();
    const powerTab = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Power',
    );
    await act(async () => {
      powerTab?.click();
    });
    let text = container.textContent ?? '';
    expect(text).toContain('Power through the day');
    expect(container.querySelector('svg[aria-label*="Solar, load and battery"]')).not.toBeNull();

    const energyTab = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Energy',
    );
    await act(async () => {
      energyTab?.click();
    });
    text = container.textContent ?? '';
    expect(text).toContain('Energy — today and the month');
    expect(text).toContain('Solar — what the panels could make');
    expect(text).toContain('Month (× 30 days)');
  });

  it('says the system is too small when the battery runs out', async () => {
    const tiny = SYSTEMS.find((s) => s.id === 'tiny')!;
    await act(async () => {
      root?.render(
        <Dashboard
          load={load}
          system={tiny}
          sunHours={4.1}
          nightShare={0.5}
          price={209.5}
          prices={PRICE_MAP}
          outOfScope={false}
        />,
      );
    });
    expect(container.textContent).toContain('Shortfall');
  });
});
