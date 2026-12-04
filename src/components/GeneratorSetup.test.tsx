// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import GeneratorSetup from './GeneratorSetup';
import { calcLoad, type SystemSpec } from '../engine/sizing';
import systemsData from '../data/systems.json';
import pricesData from '../data/prices.json';

// Silence React's "not configured to support act(...)" warning in vitest.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SYSTEMS = systemsData.systems as unknown as SystemSpec[];
const PRICE_NUMBERS: Record<string, number> = Object.fromEntries(
  pricesData.prices.map((p) => [p.id, p.price]),
);

describe('GeneratorSetup missing prices (finding A3)', () => {
  let root: Root | null = null;
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    container.remove();
    document.body.innerHTML = '';
  });

  async function renderWith(generatorId: string) {
    root = createRoot(container);
    await act(async () => {
      root?.render(
        <GeneratorSetup
          load={calcLoad([])}
          generatorId={generatorId}
          onGeneratorChange={() => {}}
          systems={SYSTEMS}
          sunHours={4.1}
          nightShare={0.5}
          balancedTotal={null}
          prices={PRICE_NUMBERS}
        />,
      );
    });
    return container.textContent ?? '';
  }

  it('shows Not priced, never ₦0, for a unit with no stocked price', async () => {
    // Anker Solix: price null, stock "not-found" — in the data file
    // but not pickable, so it reaches this component only through
    // the generatorId prop (or a future caller).
    const text = await renderWith('anker-solix');
    expect(text).toContain('Anker Solix power stations');
    expect(text).toContain('Not priced');
    expect(text).not.toContain('₦0');
  });

  it('shows the real price for a priced unit', async () => {
    const text = await renderWith('itel-power-tank-1000');
    expect(text).toContain('₦650,000');
    expect(text).not.toContain('Not priced');
  });
});
