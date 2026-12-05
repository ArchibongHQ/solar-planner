// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import SubmitBuild from './SubmitBuild';

// Silence React's "not configured to support act(...)" warning in vitest.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  window.localStorage.clear();
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = null;
  container.remove();
  document.body.innerHTML = '';
  window.localStorage.clear();
});

function render() {
  act(() => {
    root!.render(<SubmitBuild />);
  });
  return container;
}

function setInputValue(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto =
    input instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function clickButton(label: string) {
  const btn = [...container.querySelectorAll('button')].find((b) =>
    b.textContent?.includes(label),
  )!;
  act(() => {
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

function inputByLabel(label: string): HTMLInputElement {
  const labels = [...container.querySelectorAll('label')];
  const match = labels.find((l) => l.textContent?.startsWith(label))!;
  return match.querySelector('input') as HTMLInputElement;
}

describe('SubmitBuild', () => {
  it('renders 6 steps and blocks Continue without the total', () => {
    const c = render();
    expect(c.textContent).toContain('Share your build');
    expect(c.textContent).toContain('6. Proof + contact');
    clickButton('Continue');
    expect(c.textContent).toContain('The total you paid is required');
    expect(c.textContent).toContain('1. Basics');
  });

  it('walks all 6 steps and shows the WhatsApp + payload + mailto handoff', () => {
    const c = render();
    setInputValue(inputByLabel('Total you paid'), '1950000');
    clickButton('Continue');
    expect(c.textContent).toContain('2. Part sizes');
    clickButton('Continue');
    expect(c.textContent).toContain('3. Part costs');
    clickButton('Continue');
    expect(c.textContent).toContain('4. Brands');
    clickButton('Continue');
    expect(c.textContent).toContain('5. Pictures');
    clickButton('Continue');
    expect(c.textContent).toContain('6. Proof + contact');
    clickButton('Submit my build');
    expect(c.textContent).toContain('Thank you — here is how to send it');
    expect(c.textContent).toContain('Send on WhatsApp');
    expect(c.textContent).toContain('Copy submission payload');
    expect(c.textContent).toContain('Send by email');
    expect(c.textContent).toContain('₦1,950,000');
    const wa = container.querySelector('a[href*="wa.me"]') as HTMLAnchorElement;
    expect(decodeURIComponent(wa.href)).toContain('₦1,950,000');
    const mail = container.querySelector('a[href^="mailto:"]') as HTMLAnchorElement;
    expect(decodeURIComponent(mail.href)).toContain('₦1,950,000');
  });

  it('shows inline validation for a bad number and a bad date', () => {
    const c = render();
    setInputValue(inputByLabel('Total you paid'), 'abc');
    setInputValue(inputByLabel('Date bought'), 'Nov 2026');
    clickButton('Continue');
    expect(c.textContent).toContain('The total you paid is required');
    // A non-numeric total fails the same required check.
    setInputValue(inputByLabel('Total you paid'), '1950000');
    clickButton('Continue');
    expect(c.textContent).toContain('Use a date like 2026-11');
  });

  it('saves the draft to local storage and restores it on return', () => {
    render();
    setInputValue(inputByLabel('Total you paid'), '850000');
    expect(window.localStorage.getItem('solar-planner-submit-draft')).toContain('850000');
    // Remount: the draft comes back.
    act(() => {
      root!.unmount();
    });
    root = createRoot(container);
    render();
    expect((inputByLabel('Total you paid') as HTMLInputElement).value).toBe('850000');
  });

  it('clears the saved draft once the build is submitted', () => {
    const c = render();
    setInputValue(inputByLabel('Total you paid'), '850000');
    clickButton('Continue');
    clickButton('Continue');
    clickButton('Continue');
    clickButton('Continue');
    clickButton('Continue');
    clickButton('Submit my build');
    expect(c.textContent).toContain('Thank you');
    expect(window.localStorage.getItem('solar-planner-submit-draft')).toBe('');
  });
});
