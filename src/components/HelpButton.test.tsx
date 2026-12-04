// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import HelpButton from './HelpButton';
import { allHelpIds } from '../lib/help';

// Silence React's "not configured to support act(...)" warning in vitest.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function click(el: Element) {
  act(() => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

function keydown(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('HelpButton', () => {
  let root: Root | null = null;
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    act(() => {
      root = createRoot(container);
      root.render(<HelpButton helpId="appliance:fridge" label="Fridge" />);
    });
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    container.remove();
    document.body.innerHTML = '';
  });

  it('renders a "?" button naming the item, with no modal until clicked', () => {
    const btn = container.querySelector('button');
    expect(btn?.textContent).toBe('?');
    expect(btn?.getAttribute('aria-label')).toBe('About Fridge');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('opens a dialog with the three parts, then Escape closes and focus returns', () => {
    const btn = container.querySelector('button') as HTMLButtonElement;
    click(btn);
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    const text = dialog?.textContent ?? '';
    expect(text).toContain('Fridge');
    expect(text).toContain('What it is');
    expect(text).toContain('What it is used for');
    expect(text).toContain('Why it is in the plan');
    expect(text).toContain('decides the battery');
    keydown('Escape');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(btn);
  });

  it('renders nothing for an unknown help id', () => {
    act(() => {
      root?.render(<HelpButton helpId="appliance:nope" label="Nope" />);
    });
    expect(container.querySelector('button')).toBeNull();
  });

  it('Tab stays inside the open dialog (focus trap)', () => {
    const btn = container.querySelector('button') as HTMLButtonElement;
    click(btn);
    const closeBtn = document.querySelector(
      '[role="dialog"] button[aria-label="Close help"]',
    ) as HTMLButtonElement;
    expect(document.activeElement).toBe(closeBtn);
    // cancelable: true — a real Tab keydown in the browser is cancelable,
    // and a non-cancelable synthetic event would make preventDefault a no-op.
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    act(() => {
      document.dispatchEvent(tab);
    });
    // The trap ran (default prevented) and focus never left the dialog.
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(closeBtn);
  });

  it('renders a working button for every help id in the catalogue', () => {
    const ids = allHelpIds();
    expect(ids.length).toBeGreaterThan(0);
    act(() => {
      root?.render(
        <>
          {ids.map((id) => (
            <HelpButton key={id} helpId={id} label={id} />
          ))}
        </>,
      );
    });
    const buttons = container.querySelectorAll('button');
    expect(buttons.length).toBe(ids.length);
    for (const b of buttons) {
      expect(b.getAttribute('aria-label')).toMatch(/^About /);
    }
  });
});
