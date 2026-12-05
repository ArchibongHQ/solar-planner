// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import PricesPage from './PricesPage';
import pricesData from '../data/prices.json';
import type { PriceEntry } from '../engine/optimizer';

// Silence React's "not configured to support act(...)" warning in vitest.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PRICES = pricesData.prices as unknown as PriceEntry[];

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

function renderPage() {
  act(() => {
    root!.render(
      <PricesPage
        prices={PRICES}
        lastChecked={pricesData.lastChecked}
        note={pricesData.note}
        basis="retail"
        onBasisChange={() => {}}
      />,
    );
  });
  return container;
}

describe('PricesPage', () => {
  it('renders the branded retail table and the generator levels', () => {
    const c = renderPage();
    expect(c.textContent).toContain('Reference prices');
    expect(c.textContent).toContain('Branded retail');
    expect(c.textContent).toContain('Solar generator levels');
    expect(c.textContent).toContain('Jinko Tiger Neo 650 W');
  });

  it('lets the brand-prices grid shrink on a phone (Q1)', () => {
    const c = renderPage();
    // The brand grid used to force the Prices tab 10 px past a 390 px
    // viewport: its rows carry a nowrap "Not priced — no verified
    // price found" label (~311 px) inside grid children that default
    // to min-width:auto (grid track min-content 384 px). min-w-0 on
    // the children plus a wrappable label lets the grid fit.
    const grids = [...c.querySelectorAll('.grid')];
    expect(grids.length).toBeGreaterThan(0);
    for (const grid of grids) {
      for (const child of [...grid.children]) {
        expect(child.className).toContain('min-w-0');
      }
    }
    const unpriced = c.querySelector('span.whitespace-normal:not(.block)');
    expect(unpriced?.textContent).toContain('Not priced — no verified price found');
    // The priced rows carry a source line under the price ("Derived:
    // installer-average basis · 4 Dec 2026" is 45 characters). It sits
    // inside a nowrap price span, so without its own wrap it forced
    // the grid 29 px past a 320 px viewport even after the unpriced
    // label was fixed.
    const sourceLines = [...c.querySelectorAll('span.block.whitespace-normal')];
    expect(
      sourceLines.some((s) => s.textContent?.includes('Derived: installer-average basis')),
    ).toBe(true);
  });
});
