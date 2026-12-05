// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import HowItWorks from './HowItWorks';
import ScamWatch from './ScamWatch';
import QuoteCheckTool from './QuoteCheckTool';
import { SURGE_MODEL_LIMIT } from '../engine/sizing';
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

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('HowItWorks', () => {
  it('shows the sizing steps and the surge-model limit verbatim', () => {
    act(() => {
      root!.render(<HowItWorks />);
    });
    expect(container.textContent).toContain('How it works');
    expect(container.textContent).toContain('Panels sized on the worst month');
    expect(container.textContent).toContain('Battery sized on the night');
    expect(container.textContent).toContain(SURGE_MODEL_LIMIT);
    expect(container.textContent).toContain('no inverter needed');
    expect(container.textContent).toContain('Assumptions at a glance');
    expect(container.textContent).toContain('3.5–7.5 kVA band is chosen, not observed');
  });

  it('carries the C8 positioning note: depth, not novelty', () => {
    act(() => {
      root!.render(<HowItWorks />);
    });
    expect(container.textContent).toContain('differentiation rests on depth');
    expect(container.textContent).toContain('itemised protection');
    expect(container.textContent).toContain('real builds');
  });
});

describe('QuoteCheckTool', () => {
  it('prices a quote on the installer basis by default and shows the basis', () => {
    act(() => {
      root!.render(<QuoteCheckTool prices={PRICE_MAP} />);
    });
    const btn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Check this quote'),
    )!;
    act(() => {
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    // Default inputs: 6 kVA / 5.12 kWh / 4 × 650 W, quote ₦2,500,000.
    // Installer estimate: inverter ₦570,000 + battery ₦665,600 +
    // panels 4 × ₦142,683 + install ₦300,000 + delivery ₦50,000 +
    // VAT ₦135,475, rounded to ₦2,290,000 — the quote reads +9.2%.
    expect(container.textContent).toContain('9.2% above our estimate');
    expect(container.textContent).toContain('basis: installer average');
    expect(container.textContent).toContain('₦2,290,000');
  });

  it('shows the cannot-price state, never a number, for an unpriceable spec', () => {
    act(() => {
      root!.render(<QuoteCheckTool prices={PRICE_MAP} />);
    });
    // 999 W panels have no priced model on the retail basis (the
    // installer leg prices any wattage by the per-watt rate, so the
    // basis must be retail for this spec to be unpriceable).
    const retail = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Branded retail'),
    )!;
    act(() => {
      retail.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const watts = container.querySelector(
      'input[aria-label="Watts per panel"]',
    ) as HTMLInputElement;
    setInputValue(watts, '999');
    const btn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Check this quote'),
    )!;
    act(() => {
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.textContent).toContain('Cannot price this spec');
    expect(container.textContent).not.toContain('above our estimate');
  });

  it('switches basis to branded retail and reprices', () => {
    act(() => {
      root!.render(<QuoteCheckTool prices={PRICE_MAP} />);
    });
    const retail = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Branded retail'),
    )!;
    act(() => {
      retail.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const btn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Check this quote'),
    )!;
    act(() => {
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.textContent).toContain('basis: branded retail');
    expect(container.textContent).toContain('₦2,770,000');
  });
});

describe('ScamWatch', () => {
  it('tells both overcharge stories with the real figures and links to the submit form', () => {
    act(() => {
      root!.render(<ScamWatch prices={PRICE_MAP} onOpenSubmit={() => {}} />);
    });
    expect(container.textContent).toContain('₦1,790,000');
    expect(container.textContent).toContain('₦3–5M');
    expect(container.textContent).toContain('₦3,190,000');
    expect(container.textContent).toContain('₦5M and up');
    expect(container.textContent).toContain('Fake breakers');
    expect(container.textContent).toContain('Fake panels');
    expect(container.textContent).toContain('AI-generated install photos');
    expect(container.textContent).toContain('Share your build');
  });
});
