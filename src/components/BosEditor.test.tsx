// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import BosEditor from './BosEditor';
import type { BosChoice, BosInput } from '../engine/bos';
import pricesData from '../data/prices.json';

// Silence React's "not configured to support act(...)" warning in vitest.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PRICE_NUMBERS: Record<string, number> = Object.fromEntries(
  pricesData.prices.map((p) => [p.id, p.price]),
);

/** A built Medium-class input: 8 panels, 10.24 kWh, 48 V, 6 kW. */
const INPUT: BosInput = {
  kind: 'built',
  panels: 8,
  batteryKwh: 10.24,
  batteryVoltageV: 48,
  inverterKw: 6,
  continuousW: 4800,
};

function click(el: Element) {
  act(() => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

describe('BosEditor toggleLine', () => {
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

  /** The checkbox for the named BoS line. */
  function checkboxFor(name: string): HTMLInputElement {
    const boxes = [...container.querySelectorAll('input[type="checkbox"]')];
    const found = boxes.find((b) => b.closest('li')?.textContent?.includes(name));
    expect(found, `checkbox for ${name} renders`).toBeDefined();
    return found as HTMLInputElement;
  }

  function renderEditor(choice: BosChoice, onChange: (c: BosChoice) => void) {
    act(() => {
      root?.render(
        <BosEditor input={INPUT} prices={PRICE_NUMBERS} choice={choice} onChange={onChange} />,
      );
    });
  }

  it('re-including an excluded line removes its key instead of leaving undefined', () => {
    const onChange = vi.fn();
    renderEditor({ mode: 'individual', selection: { 'dc-spd': null } }, onChange);
    const box = checkboxFor('DC surge protector');
    expect(box.checked).toBe(false);
    click(box);
    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0][0] as BosChoice;
    expect(next.mode).toBe('individual');
    // Absent means included (bosCost treats it so) — the key must be
    // gone, not left behind as undefined.
    expect('dc-spd' in next.selection).toBe(false);
    expect(next.selection).toEqual({});
  });

  it('excluding an included line marks it null, and re-including removes it again', () => {
    const onChange = vi.fn();
    renderEditor({ mode: 'individual', selection: {} }, onChange);
    const box = checkboxFor('DC surge protector');
    expect(box.checked).toBe(true);
    click(box);
    expect(onChange).toHaveBeenCalledTimes(1);
    const excluded = onChange.mock.calls[0][0] as BosChoice;
    expect(excluded.selection).toEqual({ 'dc-spd': null });

    // Re-render with the excluded choice and click again: the line
    // comes back, and the key is removed rather than left undefined.
    onChange.mockClear();
    renderEditor(excluded, onChange);
    click(checkboxFor('DC surge protector'));
    expect(onChange).toHaveBeenCalledTimes(1);
    const included = onChange.mock.calls[0][0] as BosChoice;
    expect('dc-spd' in included.selection).toBe(false);
  });
});
