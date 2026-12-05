// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import QuoteCheckTool from './QuoteCheckTool';
import type { PriceEntry, PriceMap } from '../engine/optimizer';
import pricesData from '../data/prices.json';

// Silence React's "not configured to support act(...)" warning in vitest.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PRICE_MAP: PriceMap = Object.fromEntries(
  pricesData.prices.map((p) => [
    p.id,
    { id: p.id, name: p.name, plain: p.plain, price: p.price, note: p.note, range: p.range, source: p.source, stock: (p as unknown as PriceEntry).stock },
  ]),
);

/** Set a React-controlled input's value the way a user typing would. */
function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('QuoteCheckTool', () => {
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

  it('rounds a fractional panel count to whole panels (F9)', async () => {
    await act(async () => {
      root!.render(<QuoteCheckTool prices={PRICE_MAP} />);
    });
    const retailBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Branded retail',
    )!;
    await act(async () => {
      retailBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const panelInput = container.querySelector(
      'input[aria-label="Number of panels"]',
    ) as HTMLInputElement;
    await act(async () => {
      setInputValue(panelInput, '4.5');
    });
    const checkBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Check this quote',
    )!;
    await act(async () => {
      checkBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    // 5 × Jinko 650 W at ₦156,800 = ₦784,000 — not 4.5 × ₦705,600.
    expect(container.textContent).toContain('Panels: ₦784,000');
  });

  it('states the branded-retail leg uses Deye and Pylontech (F9)', async () => {
    await act(async () => {
      root!.render(<QuoteCheckTool prices={PRICE_MAP} />);
    });
    expect(container.textContent).toContain(
      'Branded-retail estimates price the inverter as Deye and the battery as Pylontech',
    );
  });
});
