// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import App from './App';

// Silence React's "not configured to support act(...)" warning in vitest.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The approved link, exactly as Peter shared it. */
const APPROVED_QUERY =
  '?load=bulb:8:6,fan:3:10,tv:1:6,dec:1:12,lap:1:8,phone:3:3,fridge:1' +
  '&budget=5000000&state=FCT%2C%20Abuja&price=209.5&when=even';

describe('app renders the approved load', () => {
  let root: Root | null = null;
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    window.history.replaceState(null, '', APPROVED_QUERY);
    window.localStorage.clear();
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    container.remove();
    document.body.innerHTML = '';
  });

  it('shows Medium small at ~₦2.60m with the right grid cost', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const text = container.textContent ?? '';
    expect(text).toContain('Solar Planner');
    expect(text).toContain('Medium small');
    expect(text).toContain('2,600,000');
    expect(text).toContain('33,813');
    expect(text).toContain('5.4');
    expect(text).not.toContain('Out of scope');
  });

  it('shows the right-sized builds on the Compare tab', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const compareTab = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Compare',
    );
    expect(compareTab).toBeDefined();
    await act(async () => {
      compareTab?.click();
    });
    const text = container.textContent ?? '';
    expect(text).toContain('Right-sized builds');
    expect(text).toContain('Balanced');
  });

  it('shows the Dashboard tab with the simulated day', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const dashboardTab = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Dashboard',
    );
    expect(dashboardTab).toBeDefined();
    await act(async () => {
      dashboardTab?.click();
    });
    const text = container.textContent ?? '';
    expect(text).toContain('Simulated day — modelled from your plan');
    expect(text).toContain('Solar panels');
    expect(text).toContain('Battery');
    expect(text).toContain('EV charger');
  });

  it('shows payback on the Money tab', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const moneyTab = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Money',
    );
    await act(async () => {
      moneyTab?.click();
    });
    const text = container.textContent ?? '';
    expect(text).toContain('Payback');
    expect(text).toContain('Year by year');
  });

  it('still mounts on a malformed share link (finding 2)', async () => {
    window.history.replaceState(null, '', '?own=50%~1100~1~2~0~1');
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const text = container.textContent ?? '';
    expect(text).toContain('Solar Planner');
    // The bad entry is dropped and the default load applies.
    expect(text).toContain('Medium small');
  });
});
