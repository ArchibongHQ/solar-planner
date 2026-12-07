// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import BrandPicker from './BrandPicker';
import { DEFAULT_BRAND_SELECTION, type BrandSelection } from '../engine/brands';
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

function renderPicker(
  selection: Required<BrandSelection> = { ...DEFAULT_BRAND_SELECTION },
  onChange: (s: Required<BrandSelection>) => void = () => {},
) {
  act(() => {
    root!.render(
      <BrandPicker selection={selection} onChange={onChange} prices={PRICE_MAP} basis="retail" />,
    );
  });
  return container;
}

function setSelectValue(select: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    'value',
  )!.set!;
  act(() => {
    setter.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('BrandPicker', () => {
  it('defaults to the recommended brands (Deye / Pylontech / Jinko)', () => {
    const c = renderPicker();
    const selects = c.querySelectorAll('select');
    expect(selects).toHaveLength(3);
    expect((selects[0] as HTMLSelectElement).value).toBe('deye');
    expect((selects[1] as HTMLSelectElement).value).toBe('pylontech');
    expect((selects[2] as HTMLSelectElement).value).toBe('jinko');
    expect(c.textContent).toContain('Deye inverter');
    expect(c.textContent).toContain('Pylontech battery');
  });

  it('shows the recommended brand models with real prices', () => {
    const c = renderPicker();
    // Deye 6 kW and Pylontech UF5000 are priced in prices.json.
    expect(c.textContent).toContain('Deye 6 kW hybrid inverter');
    expect(c.textContent).toContain('Pylontech UF5000');
    // No naira-zero price anywhere (the intro copy itself says
    // "never ₦0", so the check is for a ₦0 price, not the words).
    expect(c.textContent).not.toMatch(/₦0[\d,]/);
    // The out-of-stock Jinko 715 W is not priced, even though a
    // price is on file for it.
    expect(c.textContent).toContain('Jinko 715 W Bifacial N-Type');
    expect(c.textContent).toContain('Not priced — no verified price found');
  });

  it('shows an unpriced brand honestly, never ₦0', () => {
    const c = renderPicker({ inverter: 'victron', battery: 'pylontech', panel: 'jinko' });
    expect(c.textContent).toContain('Not priced — no verified price found');
    expect(c.textContent).not.toMatch(/₦0[\d,]/);
  });

  it('calls onChange with the new selection when a brand is picked', () => {
    const onChange = vi.fn();
    const c = renderPicker(undefined, onChange);
    const invSelect = c.querySelector('select[aria-label="Inverter brand"]') as HTMLSelectElement;
    setSelectValue(invSelect, 'growatt');
    expect(onChange).toHaveBeenCalledWith({ inverter: 'growatt', battery: 'pylontech', panel: 'jinko' });
  });

  it('offers the best-value selection in one tap', () => {
    const onChange = vi.fn();
    const c = renderPicker(undefined, onChange);
    const btn = [...c.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Use best value'),
    )!;
    // F9: the button shows display names, not raw brand ids.
    expect(btn.textContent).toContain('Growatt');
    expect(btn.textContent).toContain('Felicity');
    expect(btn.textContent).toContain('Jinko');
    expect(btn.textContent).not.toContain('growatt');
    expect(btn.textContent).not.toContain('felicity');
    act(() => {
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith({ inverter: 'growatt', battery: 'felicity', panel: 'jinko' });
  });

  it('never repeats "(best value)" in a select option label (Q1)', () => {
    const c = renderPicker();
    const options = [...c.querySelectorAll('select option')];
    expect(options.length).toBeGreaterThan(0);
    for (const o of options) {
      // A brand whose positioning already says "best value" used to
      // get the suffix on top of it ("Jinko — best value
      // (recommended) (best value)"), which made the panels select
      // 359 px of min-content and pushed the Planner 19 px past a
      // 390 px viewport. Round 2 drops the positioning from the
      // option text entirely — it is shown as a note under the
      // select instead — so no option can repeat it.
      const hits = (o.textContent ?? '').match(/\(best value\)/g) ?? [];
      expect(hits.length).toBeLessThanOrEqual(1);
      expect(o.textContent).not.toContain(' — ');
    }
    const panelSelect = c.querySelector(
      'select[aria-label="Solar panels brand"]',
    ) as HTMLSelectElement;
    const jinko = [...panelSelect.options].find((o) => o.value === 'jinko')!;
    expect(jinko.text).toBe('Jinko (recommended)');
    const invSelect = c.querySelector(
      'select[aria-label="Inverter brand"]',
    ) as HTMLSelectElement;
    const growatt = [...invSelect.options].find((o) => o.value === 'growatt')!;
    expect(growatt.text).toBe('Growatt (best value)');
    // The positioning survives as the note line under the select.
    expect(c.textContent).toContain('best value');
  });

  it('lets the picker grid shrink below the option-text width (Q1)', () => {
    const c = renderPicker();
    const grid = c.querySelector('.grid');
    expect(grid).not.toBeNull();
    // Grid items default to min-width:auto, which would force the
    // track to the widest select's option text (357 px) and overflow
    // a phone. min-w-0 lets a closed select clip its display text;
    // the dropdown still shows the full label.
    for (const child of [...grid!.children]) {
      expect(child.className).toContain('min-w-0');
    }
    for (const s of [...c.querySelectorAll('select')]) {
      expect(s.className).toContain('min-w-0');
    }
    // The unpriced label is the longest row in the model lists; it
    // must be allowed to wrap, or the rows force the grid wide.
    const unpriced = c.querySelector('span.whitespace-normal');
    expect(unpriced?.textContent).toContain('Not priced — no verified price found');
  });

  it('says the installer basis makes brand picks not change the total', () => {
    act(() => {
      root!.render(
        <BrandPicker
          selection={{ ...DEFAULT_BRAND_SELECTION }}
          onChange={() => {}}
          prices={PRICE_MAP}
          basis="installer"
        />,
      );
    });
    expect(container.textContent).toContain('installer-average basis is on');
  });
});
