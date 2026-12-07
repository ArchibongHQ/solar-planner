// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import App from './App';

// Silence React's "not configured to support act(...)" warning in vitest.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The approved link, exactly as the user shared it. */
const APPROVED_QUERY =
  '?load=bulb:8:6,fan:3:10,tv:1:6,dec:1:12,lap:1:8,phone:3:3,fridge:1' +
  '&budget=5000000&state=FCT%2C%20Abuja&price=209.5&when=even';

/** Set a React-controlled input's value the way a user typing would. */
function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Set a React-controlled select's value the way a user choosing would. */
function setSelectValue(select: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    'value',
  )!.set!;
  setter.call(select, value);
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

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

  it('Q3: the Add and recommended-sequence buttons meet the 40 px tap target', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const addBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Add',
    );
    expect(addBtn).toBeDefined();
    expect(addBtn!.className).toContain('min-h-11');
    expect(addBtn!.className).toContain('sm:min-h-10');
    const seqBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Use the recommended sequence',
    );
    expect(seqBtn).toBeDefined();
    expect(seqBtn!.className).toContain('min-h-11');
    expect(seqBtn!.className).toContain('sm:min-h-10');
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

  it('gives a new custom appliance a fresh id after a share link (finding A1)', async () => {
    window.history.replaceState(null, '', '?own=Alpha~100~1~2~0~1|Beta~200~1~3~0~1');
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const nameInput = container.querySelector(
      'input[placeholder="e.g. Borehole pump"]',
    ) as HTMLInputElement;
    const wattsInput = container.querySelector(
      'input[placeholder="1100"]',
    ) as HTMLInputElement;
    expect(nameInput).not.toBeNull();
    await act(async () => {
      setInputValue(nameInput, 'Gamma');
      setInputValue(wattsInput, '300');
    });
    const addButton = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Add',
    );
    await act(async () => {
      addButton?.click();
    });
    // The share URL now carries the new custom as own3 — not a
    // second own1 colliding with the restored Alpha.
    const search = window.location.search;
    expect(search).toContain('own3');
    expect(search.match(/own1/g)?.length).toBe(1);
  });

  /** Render with one custom appliance (Gamma, own1) on a schedule step. */
  async function renderWithGammaStep() {
    window.history.replaceState(null, '', '?own=Gamma~300~1~2~0~1');
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const scheduleSection = container.querySelector(
      'section[aria-label="Run one after the other"]',
    )!;
    const onCheckbox = scheduleSection.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    await act(async () => {
      onCheckbox.click();
    });
    const addSelect = Array.from(scheduleSection.querySelectorAll('select')).find((s) =>
      Array.from(s.querySelectorAll('option')).some((o) =>
        o.textContent?.includes('Choose an appliance'),
      ),
    ) as HTMLSelectElement;
    await act(async () => {
      setSelectValue(addSelect, 'own1');
    });
    const addStepButton = Array.from(
      scheduleSection.querySelectorAll('button'),
    ).find((b) => b.textContent?.trim() === 'Add step');
    await act(async () => {
      addStepButton?.click();
    });
    // The step line shows the custom's raw id: nameOf only looks up
    // library appliances (a display wart outside A1–A8, not the
    // ghost-step defect itself).
    expect(container.textContent).toContain('own1 (300 W)');
  }

  it('toggling a custom appliance off removes its schedule step (finding A2)', async () => {
    await renderWithGammaStep();
    const toggle = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Gamma'),
    );
    await act(async () => {
      toggle?.click();
    });
    expect(container.textContent).not.toContain('own1 (300 W)');
    // The appliance itself is still listed, just switched off.
    expect(container.textContent).toContain('Gamma');
  });

  it('removing a custom appliance removes its schedule step (finding A2)', async () => {
    await renderWithGammaStep();
    const remove = container.querySelector(
      'button[aria-label="Remove Gamma"]',
    ) as HTMLButtonElement;
    await act(async () => {
      remove.click();
    });
    expect(container.textContent).not.toContain('own1 (300 W)');
    expect(container.textContent).not.toContain('Gamma');
  });

  it('still mounts when localStorage is blocked (finding A4)', async () => {
    // Shadow window.localStorage with a stub that throws on every
    // read and write, like a browser with storage blocked. A spyOn
    // does not work here: jsdom hands out a fresh Storage wrapper
    // per access, so a spy lands on a stale instance.
    const realStorage = window.localStorage;
    Object.defineProperty(window, 'localStorage', {
      value: {
        getItem: (): string | null => {
          throw new Error('storage blocked');
        },
        setItem: (): void => {
          throw new Error('storage blocked');
        },
        removeItem: (): void => {},
        clear: (): void => {},
        key: (): string | null => null,
        length: 0,
      },
      configurable: true,
    });
    try {
      root = createRoot(container);
      await act(async () => {
        root?.render(<App />);
      });
      expect(container.textContent).toContain('Solar Planner');
      // Toggling the theme writes storage too — it must not crash.
      const darkButton = Array.from(container.querySelectorAll('button')).find(
        (b) => b.getAttribute('aria-label') === 'Switch to dark mode',
      );
      await act(async () => {
        darkButton?.click();
      });
      expect(container.textContent).toContain('Solar Planner');
      // The theme write went to the memory fallback, not real storage.
      expect(realStorage.getItem('solar-planner-theme')).toBeNull();
    } finally {
      // Restore the real storage by value: jsdom's localStorage is
      // an own data property, so deleting the shadow would delete it.
      Object.defineProperty(window, 'localStorage', {
        value: realStorage,
        configurable: true,
      });
    }
  });

  it('still mounts when history.replaceState throws (finding A5)', async () => {
    const replaceSpy = vi
      .spyOn(window.history, 'replaceState')
      .mockImplementation(() => {
        throw new Error('replaceState blocked');
      });
    try {
      root = createRoot(container);
      await act(async () => {
        root?.render(<App />);
      });
      expect(container.textContent).toContain('Solar Planner');
      expect(replaceSpy).toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('surfaces a download failure instead of failing silently (finding A7)', async () => {
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = () => {
      throw new Error('blob URLs blocked');
    };
    URL.revokeObjectURL = () => {};
    try {
      root = createRoot(container);
      await act(async () => {
        root?.render(<App />);
      });
      const downloadButton = Array.from(container.querySelectorAll('button')).find(
        (b) => b.textContent === 'Download report',
      );
      await act(async () => {
        downloadButton?.click();
      });
      const alert = container.querySelector('[role="alert"]');
      expect(alert?.textContent).toContain('could not be downloaded');
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });

  it('downloads the report without an error (finding A7)', async () => {
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    const created: string[] = [];
    URL.createObjectURL = () => {
      created.push('blob:fake');
      return 'blob:fake';
    };
    URL.revokeObjectURL = () => {};
    try {
      root = createRoot(container);
      await act(async () => {
        root?.render(<App />);
      });
      const downloadButton = Array.from(container.querySelectorAll('button')).find(
        (b) => b.textContent === 'Download report',
      );
      await act(async () => {
        downloadButton?.click();
      });
      expect(created).toHaveLength(1);
      expect(container.querySelector('[role="alert"]')).toBeNull();
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });
});

describe('Phase 3 — brand picker flows into the builds', () => {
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

  it('shows the brand picker on the Planner tab with the recommended defaults, and the Compare builds carry the brands and basis', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    expect(container.textContent).toContain('Choose your brands');
    const invSelect = container.querySelector(
      'select[aria-label="Inverter brand"]',
    ) as HTMLSelectElement;
    expect(invSelect.value).toBe('deye');
    const compareTab = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Compare',
    );
    await act(async () => {
      compareTab?.click();
    });
    const before = container.textContent ?? '';
    expect(before).toContain('branded retail');
    expect(before).toContain('Excludes unpriced items');
    // Switching the inverter brand to Growatt reprices the builds.
    const plannerTab = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Planner',
    );
    await act(async () => {
      plannerTab?.click();
    });
    setSelectValue(
      container.querySelector('select[aria-label="Inverter brand"]') as HTMLSelectElement,
      'growatt',
    );
    await act(async () => {
      compareTab?.click();
    });
    const after = container.textContent ?? '';
    expect(after).not.toBe(before);
  });

  it('shows the median-build benchmark and the generator-cost model on the Money tab', async () => {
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
    // The median is computed from builds.json when the Money tab
    // opens (F6) — poll until the lazy load lands.
    for (let i = 0; i < 20; i++) {
      if (container.textContent?.includes('The typical real build costs')) break;
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });
    }
    const text = container.textContent ?? '';
    expect(text).toContain('The typical real build costs');
    expect(text).toContain('₦2,200,000');
    expect(text).toContain('What a generator costs instead');
    expect(text).toContain('Petrol (litres a day)');
  });

  it('shows the grouped navigation and the new Learn tabs', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const text = container.textContent ?? '';
    // Group labels are screen-reader group names now, not visible text:
    // the nav is one scrollable row (round-2 rebuild), so the labels
    // live on role="group" aria-labels instead of visible headings.
    const groups = Array.from(
      container.querySelectorAll('nav [role="group"]'),
    ).map((g) => g.getAttribute('aria-label'));
    expect(groups).toEqual(['Plan tools', 'Learn', 'Data']);
    expect(text).toContain('Real Builds');
    expect(text).toContain('Scenarios');
    expect(text).toContain('How it works');
    expect(text).toContain('Scam watch');
    const buildsTab = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Real Builds',
    );
    await act(async () => {
      buildsTab?.click();
    });
    // The lazy load needs a tick under test.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 100));
    });
    expect(container.textContent).toContain('13 real Nigerian builds');
  });

  it('opens the Privacy page from the footer link (G5)', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const privacyLink = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.startsWith('Privacy —'),
    );
    expect(privacyLink).toBeDefined();
    await act(async () => {
      privacyLink?.click();
    });
    const text = container.textContent ?? '';
    expect(text).toContain('What is collected');
    expect(text).toContain('no analytics');
  });

  it('applies a scenario with its stated hours, not the catalogue hours (F2)', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(<App />);
    });
    const scenariosTab = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Scenarios',
    );
    expect(scenariosTab).toBeDefined();
    await act(async () => {
      scenariosTab?.click();
    });
    // The lazy scenario data needs a tick under test.
    for (let i = 0; i < 20; i++) {
      if (container.textContent?.includes('hair salon')) break;
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50));
      });
    }
    expect(container.textContent).toContain('hair salon');
    const card = [...container.querySelectorAll('article')].find((a) =>
      a.textContent?.includes('hair salon'),
    )!;
    const applyBtn = [...card.querySelectorAll('button')].find(
      (b) => b.textContent === 'Use this scenario',
    )!;
    await act(async () => {
      applyBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    // Back on the planner: the hair dryer runs 3 h a day — the
    // scenario states 3 h, the catalogue says 0.25 h — and the load
    // is ~6.6 kWh/day, not ~3.3.
    const nameSpan = [...container.querySelectorAll('span')].find(
      (s) => s.textContent === 'Hair dryer',
    )!;
    const dryerCard = nameSpan.closest('div.rounded-xl')!;
    const outputs = [...dryerCard.querySelectorAll('output')];
    expect(outputs).toHaveLength(2);
    expect(outputs[1].textContent).toContain('3');
    expect(container.textContent).toContain('6.6');
  });
});
